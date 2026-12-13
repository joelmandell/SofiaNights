"""Generate offline exterior walls from a Geofabrik OSM extract."""
import hashlib, json, math, sys
from pathlib import Path
import osmium

source = Path(sys.argv[1])
cells = {}
scale = 111320*math.cos(math.radians(42.693))

class Buildings(osmium.SimpleHandler):
    def way(self,w):
        kind = w.tags.get('building')
        if not kind or kind in ('no','roof','construction') or not w.is_closed() or len(w.nodes)<4:
            return
        n = w.nodes[0]
        if not n.location.valid() or abs(n.lon-23.328)*scale>26000 or abs(n.lat-42.693)*111320>26000:
            return
        pts = [(round((n.lon-23.328)*scale),round((42.693-n.lat)*111320)) for n in w.nodes if n.location.valid()]
        if any(abs(x)<=1200 and abs(y)<=1200 for x,y in pts):
            return
        area = sum(x*b-y*a for (x,y),(a,b) in zip(pts,pts[1:]))
        if abs(area)<24:
            return
        try:
            floors = max(1,min(60,int(float(w.tags.get('building:levels','')))))
        except (ValueError,OverflowError):
            floors = 5 if kind=='apartments' else 1 if kind in ('garage','shed','garages') else 2
        if area<0:
            pts.reverse()
        x,y = pts[0]
        key = f'{x//600+2},{y//600+2}'
        cells.setdefault(key,[]).append([floors,*[v for p in pts[:-1] for v in p]])

Buildings().apply_file(str(source),locations=True,idx='flex_mem')
print(len(cells),sum(map(len,cells.values())))
with open('game/js/outer-data.js','w') as f:
    print('// © OpenStreetMap contributors ODbL via Geofabrik https://www.openstreetmap.org/copyright',file=f)
    print('//',source.name,hashlib.sha256(source.read_bytes()).hexdigest(),file=f)
    print('const SofiaOuterBuildings = '+json.dumps(cells,separators=(',',':'))+';',file=f)
