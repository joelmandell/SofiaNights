"""Generate directed exterior circulation routes from the same Geofabrik PBF as city-data."""
import hashlib
import json
import math
import sys
from pathlib import Path

import networkx as nx
import osmium

source = Path(sys.argv[1])
digest = hashlib.sha256(source.read_bytes()).hexdigest()
with open('game/js/city-data.js') as f:
    assert digest in ''.join(next(f) for _ in range(4))

scale = 111320 * math.cos(math.radians(42.693))
graph = nx.DiGraph()
places = {}
lights = set()
restrictions = []
major = ('motorway','trunk','primary','secondary','tertiary')


class Streets(osmium.SimpleHandler):
    def node(self, n):
        if n.tags.get('highway') == 'traffic_signals':
            lights.add(n.id)

    def relation(self, rel):
        if rel.tags.get('type')=='restriction':
            restrictions.append((rel.tags.get('restriction',''),{m.role:m.ref for m in rel.members}))

    def way(self, w):
        kind = w.tags.get('highway','').removesuffix('_link')
        if kind not in (*major,'unclassified','residential','living_street'):
            return
        if w.tags.get('tunnel','no')!='no' or any(w.tags.get(k) in ('private','no','bus') for k in ('motor_vehicle','access','vehicle','motorcar')):
            return
        one = w.tags.get('oneway','yes' if kind=='motorway' or w.tags.get('junction')=='roundabout' else 'no')
        previous = None
        for n in w.nodes:
            if not n.location.valid():
                previous = None
                continue
            x,y = round((n.lon-23.328)*scale),round((42.693-n.lat)*111320)
            if max(abs(x),abs(y))>26000 or max(abs(x),abs(y))<1220:
                previous = None
                continue
            places[n.ref]=(x,y)
            if previous is not None:
                a,b=places[previous]
                distance=math.hypot(x-a,y-b)
                if distance and (min(x,a)>1210 or max(x,a)<-1210 or min(y,b)>1210 or max(y,b)<-1210):
                    props=dict(length=distance,way=w.id,major=int(kind in major),ring='18' in w.tags.get('ref','').split(';'))
                    if one!='-1':
                        graph.add_edge(previous,n.ref,**props)
                    if one not in ('yes','true','1'):
                        graph.add_edge(n.ref,previous,**props)
            previous=n.ref


Streets().apply_file(str(source),locations=True,idx='flex_mem')
# Exclude edges where the mapped right-hand lane intersects a wall or
# unbridged water. The input polygons are those used for walking clearance.
import shapely as geo
import numpy as np


def read_cells(name):
    with open('game/js/'+name+'.js') as f:
        return json.loads(f.read().split(' = ',1)[1].strip().rstrip(';'))


barriers = []
for cell in read_cells('outer-data').values():
    for row in cell:
        poly = geo.Polygon(list(zip(row[1::2],row[2::2])))
        if poly.is_valid:
            barriers.append(poly)
for cell in read_cells('outer-water-data').values():
    for n in range(0,len(cell),6):
        barriers.append(geo.Polygon(list(zip(cell[n:n+6:2],cell[n+1:n+6:2]))))
index = geo.STRtree(barriers)
edges = list(graph.edges)
lanes = []
for a,b in edges:
    x,y = places[a]
    u,v = places[b]
    edge = graph[a][b]
    shift = (2.75 if edge['major'] else 1.95)/edge['length']
    dx,dy = (y-v)*shift,(u-x)*shift
    lanes.append([(x+dx,y+dy),(u+dx,v+dy)])
hits = index.query(geo.linestrings(lanes),predicate='dwithin',distance=2.15)[0]
graph.remove_edges_from(edges[i] for i in np.unique(hits))
print('Excluded blocked lanes',len(np.unique(hits)),flush=True)
del lanes, edges, barriers, index

limits={}
for rule,roles in restrictions:
    if roles.get('via') in places and 'from' in roles and 'to' in roles:
        limits.setdefault((roles['via'],roles['from']),[]).append((rule,roles['to']))

def legal(path):
    for i,b in enumerate(path):
        a,c=path[i-1],path[(i+1)%len(path)]
        prev,nxt=graph[a][b]['way'],graph[b][c]['way']
        if any((rule.startswith('only_') and nxt!=to) or
               (rule.startswith('no_') and nxt==to and (rule!='no_u_turn' or a==c))
               for rule,to in limits.get((b,prev),[])):
            return False
    return True


# Seed long links in each neighbourhood. Paths use shared OSM node IDs,
# never projected intersections. Avoid immediate reversal on two-way edges.
candidates={}
for a,b,d in graph.edges(data=True):
    x,y=places[a]
    if d['major'] or max(abs(x),abs(y))<10000:
        candidates.setdefault((x//500,y//500),[]).append((d['ring'],d['major'],d['length'],a,b))
seen=set()
routes=[]
for key,links in sorted(candidates.items()):
    count=0
    for ring,_,length,a,b in sorted(links,reverse=True)[:24]:
        if (a,b) in seen or length<10:
            continue
        reverse=graph.get_edge_data(b,a)
        if reverse:
            graph.remove_edge(b,a)
        try:
            path=nx.shortest_path(graph,b,a,weight='length')
        except nx.NetworkXNoPath:
            continue
        finally:
            if reverse:
                graph.add_edge(b,a,**reverse)
        edges=list(zip(path,path[1:]+path[:1]))
        distance=sum(graph[u][v]['length'] for u,v in edges)
        if not 200<=distance<=16000 or not legal(path):
            continue
        if sum(graph[u][v]['length'] for u,v in edges if (u,v) in seen)>.65*distance:
            continue
        seen.update(edges)
        routes.append([[*places[u],graph[u][v]['major'],u if u in lights else 0] for u,v in edges])
        count+=1
        if count>=(3 if ring else 2):
            break
print(len(routes),len(seen),len({n for p in routes for x,y,k,n in p if n}))
with open('game/js/outer-traffic-data.js','w') as f:
    print('// © OpenStreetMap contributors ODbL via Geofabrik https://www.openstreetmap.org/copyright',file=f)
    print('//',source.name,digest,file=f)
    print('const SofiaOuterRoutes = '+json.dumps(routes,separators=(',',':'))+';',file=f)
