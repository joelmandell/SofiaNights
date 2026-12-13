"""Generate clipped water triangles from a Geofabrik OSM PBF (osmium, shapely >=2.1)."""
import hashlib
import json
import math
import sys
from pathlib import Path

import osmium
import shapely as geo

source = Path(sys.argv[1])
scale = 111320 * math.cos(math.radians(42.693))
extent = geo.box(-26000, -26000, 26000, 26000)
central = geo.box(-1200, -1200, 1200, 1200)
factory = osmium.geom.WKBFactory()
water, bridges = [], []


def project(points):
    return [((lon-23.328)*scale, (42.693-lat)*111320) for lon, lat in points]


class Water(osmium.SimpleHandler):
    def area(self, a):
        if a.tags.get('natural') != 'water' and a.tags.get('waterway') != 'riverbank':
            return
        polygon = geo.from_wkb(factory.create_multipolygon(a))
        if not polygon.intersects(geo.box(23.00, 42.45, 23.66, 42.94)):
            return
        projected = geo.transform(polygon, project)
        if projected.is_valid:
            water.append(projected)
        else:
            water.append(geo.make_valid(projected))

    def way(self, w):
        if not w.tags.get('highway') or w.tags.get('bridge','no') == 'no':
            return
        line = geo.LineString(project([(n.lon,n.lat) for n in w.nodes if n.location.valid()]))
        if line.intersects(extent):
            # Approximate deck widths consistent with rendered major/minor streets.
            major = w.tags['highway'].removesuffix('_link') in ('motorway','primary','secondary','trunk','tertiary')
            bridges.append(line.buffer(6 if major else 3.5))


Water().apply_file(str(source), locations=True, idx='flex_mem')
wet = geo.union_all(water).intersection(extent).difference(central)
wet = wet.difference(geo.union_all(bridges)).simplify(.65)
cells = {}
for polygon in geo.get_parts(wet):
    if polygon.area < 1:
        continue
    if polygon.area > 150000:
        print(round(polygon.area),list(map(round,polygon.representative_point().coords[0])))
    x0,y0,x1,y1 = polygon.bounds
    for i in range(math.floor(x0/600),math.floor(x1/600)+1):
        for j in range(math.floor(y0/600),math.floor(y1/600)+1):
            clip = polygon.intersection(geo.box(i*600,j*600,(i+1)*600,(j+1)*600))
            if clip.area == 0:
                continue
            for tri in geo.get_parts(geo.constrained_delaunay_triangles(clip)):
                points = [round(v,1) for p in tri.exterior.coords[:3] for v in p]
                a,b,c,d,e,f = points
                cross = (c-a)*(f-b)-(e-a)*(d-b)
                if abs(cross)<.001:
                    continue
                if cross>0:
                    points = [a,b,e,f,c,d]
                cells.setdefault(f'{i+2},{j+2}',[]).extend(points)

print(len(water),len(bridges),len(cells),sum(map(len,cells.values()))//6)
with open('game/js/outer-water-data.js','w') as f:
    print('// © OpenStreetMap contributors ODbL via Geofabrik https://www.openstreetmap.org/copyright',file=f)
    print('//',source.name,hashlib.sha256(source.read_bytes()).hexdigest(),file=f)
    print('const SofiaOuterWater = '+json.dumps(cells,separators=(',',':'))+';',file=f)
