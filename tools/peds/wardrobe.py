"""Offline outfit finish for the close MakeHuman LOD. Units are actor heights."""
import json
import runpy
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

glb = runpy.run_path(str(Path(__file__).parents[1] / 'normalize-skinned-glb.py'))


def panels(folder, actor):
    """Recover garment islands before decimation mixes neighbouring surfaces."""
    doc, buf = glb['read_glb'](folder / (actor+'.raw.glb'))
    groups = json.loads((folder / (actor+'.parts.json')).read_text())
    def attr(name):
        index = doc['meshes'][0]['primitives'][0]['attributes'][name]
        a = doc['accessors'][index]
        view = doc['bufferViews'][a['bufferView']]
        return np.frombuffer(buf, '<f4', 3*a['count'], view.get('byteOffset', 0)).reshape(-1, 3)
    xyz = attr('POSITION')
    rgb = attr('COLOR_0')
    offset = 0
    roles = np.zeros(len(xyz), dtype=int)
    for name, count in groups:
        region = slice(offset, offset+count)
        offset += count
        if 'shoes' in name:
            roles[region] = 3
        elif 'suit' in name or 'coat' in name:
            points = xyz[region]
            unique, ids = np.unique(points, axis=0, return_inverse=True)
            edges = ids.reshape(-1, 3)
            graph = coo_matrix((np.ones(count), (ids.ravel(),np.roll(edges,1,1).ravel())),shape=(len(unique),)*2)
            n, labels = connected_components(graph,directed=False)
            ids = labels[ids.ravel()]
            for i in range(n):
                y = points[ids == i,1]
                upper = y.max() > .62 or y.min() > .55 or "coat" in name
                roles[region][ids == i] = 1 if upper else 2
    assert offset == len(xyz)
    return cKDTree(np.column_stack((xyz,rgb*.05))), roles


def colour(hex_code):
    return np.array(list(bytes.fromhex(hex_code)), dtype=float)


# Artist palettes indexed by stable catalogue portrait number.
TOP = """
503b38 902b31 286657 88283e 1b263b 673743
c17c26 335757 39432c d8c9a8 27394c b69654
863535 26486a 344443 924f2f efe1ca 345879
532e43 bb6a23 61574e 741f27 6e3443 263c51
342d29 8c232e 26354d 333333 934c26 28514b
514439 44283e 353c36 b59b77 31384c 773625
""".split()
BOTTOM = '233043 233748 27282e 244466 1b263b 262531 514533 2e3336 343b2d 18233c 27394c 405458'.split()
SHOE = '50291a 222022 302116 978473 1f1b18 4d3121'.split()


def finish(folder, entry, streams, indices, step=15):
    number = entry['portrait']
    xyz = np.asarray(streams['POSITION']).reshape(-1,3)
    rgb = np.asarray(streams['COLOR_0'], dtype=float).reshape(-1,3)
    joints = np.asarray(streams['JOINTS_0']).reshape(-1,4)
    weights = np.asarray(streams['WEIGHTS_0']).reshape(-1,4)
    tree, groups = panels(folder, entry['id'])
    role = groups[tree.query(np.column_stack((xyz,rgb*(.05/255))))[1]]
    x,y,z = xyz.T
    upper, lower, shoes = role == 1, role == 2, role == 3
    assert upper.any() and shoes.any()
    if number == 1:  # connected shirt and denim
        lower = upper & (y < .55)
        upper &= ~lower
    if number == 12:  # bib overalls
        lower |= upper & (y < .69)
        upper &= ~lower

    # Fit the hidden trouser layer against the thigh. Ease both
    # panels over the flexed knee, tapering back to the original waist.
    if entry.get('outerwear') == 'punkduck_winter_coat':
        ease = np.clip((.55-y)/.13,0,1)
        shin = np.clip((y-.24)/.11,0,1)
        z[lower] -= (.025*ease*shin*np.clip(z/.045,-1,1))[lower]
        panel = upper & (y < .55) & (np.abs(x)<.14)
        z[panel] += (.037*ease*np.clip(z/.06,-1,1))[panel]
        streams['POSITION'][:] = xyz.ravel().tolist()

    def dye(mask, swatch):
        if not mask.any():
            return
        base = rgb[mask]
        # Retain highlights and source folds without inheriting the old hue.
        light = base @ np.array([.3,.59,.11])
        value = ((light+9)/(np.median(light)+9))**.81
        rgb[mask] = colour(swatch)*value[:,None] + (base-light[:,None])*.15

    if step >= 1 and not entry['winter']:
        dye(upper, TOP[number-1])
    if step >= 2:
        dye(lower, BOTTOM[(number-1)%12])
    if step >= 3:
        dye(shoes, SHOE[int(entry['shoes'][-1])-1])
        if entry['shoes'] in ('shoes03','shoes04','shoes06'):
            rgb[shoes & (y<.014)] = colour('c8bfaa')
    if step >= 4 and entry['winter']:
        dye(upper, TOP[number-1])
    if step >= 5 and number in (2,7,10,15,19):
        # Warp and weft aligned across sleeves and body.
        fabric = (.73 + .24*np.cos(y*146) + .17*np.cos(x*165))
        rgb[upper] *= fabric[upper,None]
    if step >= 6 and number in (6,8,13,16,20,22):
        rib = .68 + .32*np.cos(y*150)
        rgb[upper] *= rib[upper,None]
    streams['COLOR_0'][:] = rgb.round().clip(0,255).astype(int).ravel().tolist()

    # Find the camera-facing or back-facing cloth intersection at a rest
    # position. Interpolated weights keep trim on the same walking skeleton.
    triangles = np.asarray(indices).reshape(-1,3)
    triangles = triangles[upper[triangles].all(axis=1)]
    a,b,c = xyz[triangles].transpose(1,0,2)
    u,v = b-a,c-a
    determinant = u[:,0]*v[:,1]-u[:,1]*v[:,0]
    determinant[abs(determinant)<1e-10] = np.nan

    def point(px,py,lift=.002,side=1):
        dx,dy = px-a[:,0],py-a[:,1]
        s = (dx*v[:,1]-dy*v[:,0])/determinant
        t = (dy*u[:,0]-dx*u[:,1])/determinant
        depths = a[:,2]+s*u[:,2]+t*v[:,2]
        valid = (s>=-1e-6)&(t>=-1e-6)&(s+t<=1.000001)
        i = np.argmax(np.where(valid,side*depths,-np.inf))
        if not valid[i]:
            raise ValueError((number,px,py))
        skin = {}
        for vertex,factor in zip(triangles[i],(1-s[i]-t[i],s[i],t[i])):
            for joint,w in zip(joints[vertex], weights[vertex]):
                skin[joint] = skin.get(joint,0.)+w*factor
        bones = sorted(skin,key=skin.get,reverse=True)[:4]
        values = np.asarray([skin[j] for j in bones])
        return np.array([px,py,depths[i]+side*lift]),bones,values/values.sum()

    def triangle(p,q,r,tint):
        n = np.cross(q[0]-p[0],r[0]-p[0])
        n /= max(np.linalg.norm(n),1e-10)
        for pos,bones,w in (p,q,r):
            indices.append(len(streams['POSITION'])//3)
            streams['POSITION'].extend(pos)
            streams['NORMAL'].extend(n)
            streams['COLOR_0'].extend(bytes.fromhex(tint))
            streams['JOINTS_0'].extend(bones+[0]*(4-len(bones)))
            streams['WEIGHTS_0'].extend(w.tolist()+[0.]*(4-len(w)))

    def tape(start,end,width,tint,lift=.002,side=1):
        path = np.subtract(end,start)
        length = np.linalg.norm(path)
        offset = np.array([-path[1],path[0]])*width*.5/length
        last = None
        for p in np.linspace(start,end,2+int(length/.009)):
            left,right = [point(*(p+k*offset),lift,side) for k in (-side,side)]
            if last:
                triangle(last[0],left,right,tint)
                triangle(last[0],right,last[1],tint)
            last = (left,right)

    def disc(cx,cy,radius,tint,lift=.004,side=1):
        center = point(cx,cy,lift+.001,side)
        ring = [point(cx+radius*np.cos(t),cy+radius*np.sin(t),lift,side)
                for t in np.linspace(0,side*2*np.pi,13)]
        for p,q in zip(ring,ring[1:]):
            triangle(center,p,q,tint)

    if step >= 7 and number in (3,4,13,17,20,24):
        # Layered mountain screen print.
        for cx,h,ink in ((-.019,.021,'e6c087'),(.014,.032,'ece5cb')):
            tape((cx-.023,.69),(cx,.69+h),.005,ink)
            tape((cx,.69+h),(cx+.023,.69),.005,ink)
        disc(-.016,.724,.008,'e48639')
    if step >= 8 and number in (1,9,21,22):
        tape((0,.565),(0,.772),.009,'201e1c')
        tape((0,.565),(0,.772),.003,'b0a694',.0035)
        tape((0,.765),(.003,.748),.006,'dbc593',.005)
    if step >= 9 and entry['winter'] and entry['sex']=='male':
        for cy in (.596,.664):
            for cx in (-.028,.028):
                disc(cx,cy,.0065,'161212')
                disc(cx,cy,.0045,'98714c',.006)
    if step >= 10 and number in (5,11,25,27,31,35):
        tape((.035,.743),(.068,.748),.013,'eae2ca')
        tape((.034,.736),(.069,.741),.006,'191b23',.004)
    if step >= 11 and number in (15,17,19,26,30,34,36):
        for cx,cy in ((-.004,0),(.004,0),(0,.005),(0,-.005)):
            disc(.049+cx,.732+cy,.005,'efd198')
        disc(.049,.732,.004,'93392a',.006)
    if step >= 12 and entry['winter'] and entry['sex']=='female':
        for side in (-1,1):
            tape((side*.044,.797),(-side*.012,.678),.031,'282332',.009+side*.003)
            tape((side*.055,.793),(-side*.001,.674),.004,'cea568',.011+side*.003)
    if step >= 13 and number in (2,7,10,14,18,24):
        for side in (-1,1):
            # Extend each strap across the shoulder crown and into the bag.
            for width,tint,lift in ((.02,'1d2024',.004),(.012,'805c43',.006)):
                tape((side*.055,.793),(side*.054,.628),width,tint,lift)
                tape((side*.055,.793),(side*.054,.744),width,tint,lift,-1)
                def bridge(cx):
                    front = point(cx,.793,lift)
                    back = point(cx,.793,lift,-1)
                    near = upper & (abs(x-cx)<.008)
                    crown = max(y[near])+.002+lift
                    # Quadratic arch tangent to the front/rear straps.
                    for t in np.linspace(0,np.pi,13):
                        s = (1-np.cos(t))*.5
                        p = front[0]*(1-s)+back[0]*s
                        p[1] += (crown-.793)*np.sin(t)
                        yield (p,*front[1:])
                edge,other = [list(bridge(side*.055+k*width*.5)) for k in (-1,1)]
                for i in range(len(edge)-1):
                    triangle(edge[i],other[i],edge[i+1],tint)
                    triangle(other[i],other[i+1],edge[i+1],tint)
    if step >= 14 and number in (2,7,10,14,18,24):
        # Sew a rounded, closed bag into the shirt back. Interpolate the
        # same weights for the vents and zipper to keep seams together.
        def pack(x,y,extra=0):
            loft = .045-.012*(x/.06)**4-.01*((y-.69)/.075)**4
            return point(x,y,loft+extra,-1)
        def panel(strip,following,tint):
            for i in range(len(strip)-1):
                triangle(strip[i],following[i],strip[i+1],tint)
                triangle(strip[i+1],following[i],following[i+1],tint)
        rows = []
        for y in np.linspace(.615,.765,16):
            span = .06 - .012*((y-.69)/.075)**10
            row = [pack(x,y) for x in np.linspace(-span,span,13)]
            if rows:
                panel(rows[-1],row,'674331')
            rows.append(row)
        for rim in (rows[0],rows[-1][::-1],[r[0] for r in rows[::-1]],[r[-1] for r in rows]):
            inner = [point(*p[:2],-.005,-1) for p,*_ in rim]
            panel(inner,rim,'382721')
    if step >= 15 and number in (2,7,10,14,18,24):
        for y,width,tint,lift in ((.674,.009,'211b18',.003),(.672,.003,'bc9e7a',.005)):
            panel(*[[pack(x,cy,lift) for x in np.linspace(-.053,.053,13)] for cy in (y,y+width)], tint)
        panel(*[[pack(x,cy,.008) for x in (.035,.041)] for cy in (.651,.674)], 'd7b779')
