"""Generate offline city overview. Pass Geofabrik Bulgaria PBF and Sofia GTFS zip."""
import csv, hashlib, io, json, math, sys, zipfile
from pathlib import Path
import osmium

pbf, feed = map(Path, sys.argv[1:])
roads, places, lines, shapes = [], [], {}, {}
def project(lat, lon):
    # integer metres from City Garden
    return [round((float(lon)-23.328)*111320*math.cos(math.radians(42.693))),
            round((42.693-float(lat))*111320)]

def inside(x,y):
    return abs(x)<=26000 and abs(y)<=26000

class City(osmium.SimpleHandler):
    def node(self,n):
        if n.tags.get('place') in ('suburb','quarter','neighbourhood','town','village') and n.tags.get('name'):
            p = project(n.location.lat,n.location.lon)
            if inside(*p):
                places.append([*p,n.tags['name'],n.tags.get('name:en','')])

    def way(self,w):
        kind = w.tags.get('highway','').removesuffix('_link')
        if kind not in ('motorway','primary','secondary','trunk','tertiary','unclassified',
                        'residential','service','living_street','pedestrian'):
            return
        points = [project(n.lat,n.lon) for n in w.nodes if n.location.valid()]
        if len(points)>1 and any(inside(*p) for p in points):
            ring = kind in ('trunk','primary') and '18' in w.tags.get('ref','').split(';')
            roads.append([2 if ring else int(kind in ('motorway','primary','secondary','trunk','tertiary')),
                          *[v for p in points for v in p]])

City().apply_file(str(pbf),locations=True,idx='flex_mem')
with zipfile.ZipFile(feed) as z:
    def rows(name):
        return csv.DictReader(io.TextIOWrapper(z.open(name+'.txt'),encoding='utf-8-sig'))
    for r in rows('routes'):
        lines[r['route_id']]=[r['route_type'],r['route_short_name']]
    trips = sorted({(r['route_id'],r['shape_id']) for r in rows('trips') if r['shape_id']})
    for r in rows('shapes'):
        shapes.setdefault(r['shape_id'],[]).append((int(r['shape_pt_sequence']),*project(r['shape_pt_lat'],r['shape_pt_lon'])))
    routes = [[*lines[line],*[v for _,x,y in sorted(shapes[s]) for v in (x,y)]] for line,s in trips]
    trip_modes = {r['trip_id']:lines[r['route_id']][0] for r in rows('trips')}
    stop_modes = {}
    for r in rows('stop_times'):
        stop_modes.setdefault(r['stop_id'],set()).add(trip_modes[r['trip_id']])
    stops = [[*project(r['stop_lat'],r['stop_lon']),r['stop_name'],sorted(stop_modes[r['stop_id']])]
             for r in rows('stops') if r['stop_id'] in stop_modes]
data = dict(roads=roads,places=places,routes=routes,stops=stops)
print({k:len(v) for k,v in data.items()})
with open('game/js/city-data.js','w') as f:
    print('// © OpenStreetMap contributors ODbL via Geofabrik https://www.openstreetmap.org/copyright',file=f)
    print('// Sofia Urban Mobility Centre CC BY 4.0 https://gtfs.sofiatraffic.bg/api/v1/static',file=f)
    for path in (pbf,feed):
        print('//',path.name,hashlib.sha256(path.read_bytes()).hexdigest(),file=f)
    print('const SofiaCityData = '+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';',file=f)
