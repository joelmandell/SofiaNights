"""Build game/js/roads.js from an OpenStreetMap extract of Sofia.

    python3 tools/make-roads.py [extract.osm.pbf] [out.js]
    python3 tools/make-roads.py --interior-crossings extract.osm.pbf existing.js
    python3 tools/make-roads.py --grades generated.js existing.js
    python3 tools/make-roads.py --roundabouts generated.js existing.js
    python3 tools/make-roads.py --include-levski extract.osm.pbf trial.js
    python3 tools/make-roads.py --levski-slip trial.js copy-of-existing.js
    python3 tools/make-roads.py --junctions generated.js existing.js [reviewed-node-id ...]

The grades form imports only verified layer and tunnel tags for matching
way IDs and projected geometry, preserving the existing transit snapshot.

The roundabouts form restores only the reviewed shared vertices along Pirotska.
The optional Levski trial imports one reviewed slip lane and its four
services into a copy for traffic replay. It is not in the production map.
The junctions mode restores reviewed shared road endpoints, retaining bus geometry.
Node 119081321 records a crossing on an existing through link without
changing its route segments or introducing new turn permissions.
Node 3423797817 restores Akatsia's exit onto Rozova Dolina at the south edge.

The board is 96 tiles of 25 m, anchored on the City Garden (geo.js), so the
extract only needs to cover the 2.4 km square plus a margin. Geofabrik's
Bulgaria extract works:

    curl -L -o /tmp/bg.osm.pbf \\
        https://download.geofabrik.de/europe/bulgaria-latest.osm.pbf

Everything is projected with the same maths as geo.js, so a street lands on
the tile the game draws it on. Missing lane counts use explicit road-class defaults. Preserve OSM
route relation IDs, transport modes and ordered stop node IDs.
"""
import json
import math
import os
import sys

import osmium

ANCHOR = (42.6930, 23.3280)      # City Garden, the board's centre
CX, CY = 48, 48
M_PER_TILE = 25.0
M_PER_DEG_LAT = 111320.0
HALF = 1350.0                    # metres of the board plus a margin
TOL = 2.0                        # metres kept when a polyline is simplified

KEEP = {
    'motorway': 1, 'trunk': 1, 'primary': 1, 'secondary': 1, 'tertiary': 1,
    'unclassified': 1, 'residential': 1, 'living_street': 1, 'service': 1,
    'pedestrian': 1,
}
# lanes when the way does not say: the usual width of that class in Sofia
DEFAULT_LANES = {
    'motorway': 4, 'trunk': 4, 'primary': 4, 'secondary': 3, 'tertiary': 2,
    'unclassified': 2, 'residential': 2, 'living_street': 1, 'service': 1,
    'pedestrian': 0,
}


def m_per_deg_lon(lat):
    return M_PER_DEG_LAT * math.cos(math.radians(lat))


def to_tile(lat, lon):
    m_n = (lat - ANCHOR[0]) * M_PER_DEG_LAT
    m_e = (lon - ANCHOR[1]) * m_per_deg_lon(ANCHOR[0])
    return (CX + m_e / M_PER_TILE, CY - m_n / M_PER_TILE)


def in_board(lat, lon, pad=0.0):
    x, y = to_tile(lat, lon)
    return -pad <= x <= 96 + pad and -pad <= y <= 96 + pad


def rdp(pts, tol):
    """Douglas-Peucker in tile units."""
    if len(pts) < 3:
        return pts
    ax, ay = pts[0]
    bx, by = pts[-1]
    dx, dy = bx - ax, by - ay
    span = math.hypot(dx, dy)
    worst, at = -1.0, 0
    for i in range(1, len(pts) - 1):
        px, py = pts[i]
        if span < 1e-9:
            d = math.hypot(px - ax, py - ay)
        else:
            d = abs(dy * (px - ax) - dx * (py - ay)) / span
        if d > worst:
            worst, at = d, i
    if worst <= tol:
        return [pts[0], pts[-1]]
    return rdp(pts[:at + 1], tol)[:-1] + rdp(pts[at:], tol)


def tidy(pts, tol):
    out = []
    for p in pts[:-1]:
        if not out or math.hypot(p[0] - out[-1][0], p[1] - out[-1][1]) > 0.02:
            out.append(p)
    # Both ends may be shared OSM nodes. Drop a nearby interior
    # sample instead of silently shifting the end of one approach.
    if pts:
        end = pts[-1]
        if len(out) > 1 and math.dist(out[-1], end) <= .02:
            out.pop()
        if not out or out[-1] != end:
            out.append(end)
    out = rdp(out, tol) if len(out) > 2 else out
    rounded = []
    for x, y in out:
        point = [round(x, 2), round(y, 2)]
        if not rounded or rounded[-1] != point:
            rounded.append(point)
    return rounded


class Collector(osmium.SimpleHandler):
    """One pass: nodes for the geometry, ways for the streets, relations for
    the bus lines."""

    def __init__(self, include_levski=False):
        super().__init__()
        self.include_levski = include_levski
        self.nodes = {}
        self.names = {}
        self.ways = {}
        self.routes = []

    def node(self, n):
        if n.location.valid() and in_board(n.location.lat, n.location.lon, 4):
            self.nodes[n.id] = (n.location.lat, n.location.lon)
            name = n.tags.get('name')
            if name:
                self.names[n.id] = name

    def way(self, w):
        if w.tags.get('highway') not in KEEP and not (self.include_levski and w.id == 16376297):
            return
        ids = [n.ref for n in w.nodes]
        if not any(i in self.nodes for i in ids):
            return
        self.ways[w.id] = {
            'nodes': ids,
            'tags': dict(w.tags),
        }

    def relation(self, r):
        t = r.tags
        if t.get('type') != 'route' or t.get('route') not in ('bus', 'trolleybus'):
            return
        ways, stops = [], []
        for m in r.members:
            if m.type == 'w' and m.role in ('', 'forward', 'backward'):
                ways.append(m.ref)
            elif m.type == 'n' and m.role in ('stop', 'platform', 'stop_entry_only',
                                             'stop_exit_only', 'forward_stop', 'backward_stop'):
                stops.append(m.ref)
        if not ways:
            return
        self.routes.append({
            'relationId': r.id, 'mode': t['route'],
            'ref': t.get('ref') or t.get('name') or '',
            'name': t.get('name') or '',
            'from': t.get('from') or '',
            'to': t.get('to') or '',
            'colour': t.get('colour') or '',
            'ways': ways,
            'stops': stops,
        })


def lanes_of(tags):
    cls = tags.get('highway')
    oneway = tags.get('oneway') in ('yes', 'true', '1', '-1')
    raw = tags.get('lanes')
    try:
        lanes = int(raw)
    except (TypeError, ValueError):
        source = "default"
        lanes = DEFAULT_LANES.get(cls, 2)
        if oneway and cls in ('primary', 'secondary', 'tertiary'):
            lanes = max(1, lanes - 1)
    else:
        source = "tag" if 0 <= lanes <= 8 else "clamped"
    return max(0, min(8, lanes)), oneway, source


def merge_metadata(src, dst):
    """Refresh lane and transit tags without replacing the approved geometry."""
    def read(path):
        with open(path, encoding='utf-8') as fh:
            data = fh.read()
        return [data.split('const SOFIA_ROADS', 1)[0]] + [
            json.JSONDecoder().raw_decode(data.split('const SOFIA_' + key + ' = ', 1)[1])[0]
            for key in ('ROADS', 'BUS', 'BUS_STOPS')]

    header, fresh, routes, _ = read(src)
    timestamp = header.split('Extract replication timestamp: ', 1)[1].splitlines()[0]
    before, roads, bus, stops = read(dst)
    by_id = {r['i']: r for r in fresh}
    for way in roads:
        match = by_id.get(way['i'])
        if not match or any(match[k] != way[k] for k in ('c', 'l', 'o', 'r')):
            raise ValueError(f"unmatched lane attributes for {way['i']}")
        way['laneSource'] = match['laneSource']

    def signature(route):
        return [route[k] for k in ('n', 't', 'c', 'p')] + [
            [{k: v for k, v in stop.items() if k != 'nodeId'} for stop in route['s']]]

    used = set()
    for route in bus:
        matches = [r for r in routes if signature(r) == signature(route)]
        if len(matches) != 1 or matches[0]['relationId'] in used:
            raise ValueError(f"ambiguous or missing route {route['n']}")
        match = matches[0]
        used.add(match['relationId'])
        route.update(mode=match['mode'], relationId=match['relationId'], s=match['s'])
    provenance = 'Lane and route metadata only (original geometry date unknown): ' + timestamp
    for line in before.splitlines():
        if line.startswith(('   Pirotska roundabout geometry ', '   Shared road endpoints ')):
            provenance += '\n' + line
    write_network(dst, roads, bus, stops, provenance)


def merge_junctions(src, dst, endpoints=False, nodes=None, slip=False):
    """Restore reviewed road endpoints or the Pirotska rings."""
    def read(path):
        with open(path, encoding='utf-8') as fh:
            before, body = fh.read().split('const SOFIA_ROADS = ', 1)
        rows, after = body.split(';\n', 1)
        return before, json.loads(rows), after

    header, fresh, _ = read(src)
    stamp = header.split('Extract replication timestamp: ', 1)[1].splitlines()[0]
    before, roads, after = read(dst)
    by_id = {way['i']: way for way in fresh}
    current = {way['i']: way for way in roads}
    if slip:
        link = by_id[16376297]
        if (link['c'], link['o'], link['startNode'], link['endNode']) != (
                'primary_link', 1, 168728843, 119079678):
            raise ValueError('Review Levski slip road direction and endpoints')
        for way, point in [(53562667, 0), (53562668, -1)]:
            if current[way]['p'][0] != link['p'][point]:
                raise ValueError('Disconnected Levski slip road')
        if link['i'] not in current:
            before = before.replace(f'{len(roads)} ways (', f'{len(roads)+1} ways (')
            roads.append(link)
        elif current[link['i']] != link:
            raise ValueError('Review changed slip road geometry')
        # Keep every vertex of the slip lane, including both junctions.
        # Simplifying the relation again cuts across the central island.
        prefix, raw = after.split('const SOFIA_BUS = ', 1)
        data, suffix = raw.split(';\n', 1)
        routes = json.loads(data)
        with open(src, encoding='utf-8') as fh:
            generated = json.JSONDecoder().raw_decode(fh.read().split('const SOFIA_BUS = ', 1)[1])[0]
        for rid in (16928721, 16130284, 14156822, 16149001):
            fresh_path = next(r['p'] for r in generated if r.get('relationId') == rid)
            if link['p'][-1] not in fresh_path or not any(q in fresh_path[:fresh_path.index(link['p'][-1])] for q in link['p'][1:-1]):
                raise ValueError('Check slip road relation membership')
            pts = next(r['p'] for r in routes if r.get('relationId') == rid)
            i, j = pts.index(link['p'][0]), pts.index(link['p'][-1])
            if j != i+1 and pts[i:j+1] != link['p']:
                raise ValueError('Review existing service geometry')
            pts[i:j+1] = link['p']
        data = json.dumps(routes, ensure_ascii=False, separators=(',', ':'))
        after = prefix + 'const SOFIA_BUS = ' + data + ';\n' + suffix
        label = '   Levski slip road (16376297): '
    elif endpoints:
        # Source endpoints confirmed by OSM node ID. Do not join
        # nearby roads by rounded distance alone.
        reviewed = {
            125290062: (276767618, 603512959),
            6304355074: (685562224, 1239365075),
            11366269640: (1225654671, 1225654668),
            11453825143: (1234144805, 22893221),
            11512178739: (1248250644, 1239220395),
        }
        if nodes == [3423797817]:
            # Akatsia ends on the one-way Rozova Dolina, just before
            # that road leaves the board. Retain its actual south exit.
            node, arm, through = nodes[0], 20270542, 253348562
            for wid in (arm, through):
                old, new = current[wid], by_id[wid]
                if (any(old.get(k) != new.get(k) for k in ('r', 'o', 'c', 'l', 'layer', 'tunnel', 'bridge'))
                        or not new['o'] or new['r'] or new.get('tunnel') or new.get('bridge') or new.get('layer')):
                    raise ValueError(f'road attributes changed for {wid}')
            points = by_id[through]['p']
            if (by_id[arm].get('endNode') != node or node not in by_id[through].get('interiorNodes', [])
                    or len(points) != 4 or points[1] != by_id[arm]['p'][-1] or points[1] != current[arm]['p'][-1]
                    or current[through]['p'] not in (points, points[::3])
                    or not points[0][1] < points[1][1] < 96 < points[2][1] < points[3][1]):
                raise ValueError(f'Akatsia shared vertex changed at {node}')
            current[through].update(p=points, exitNode=node)
            reviewed = {}
        elif nodes == [119081321]:
            # Gurko crosses 6 September inside the short two-way link.
            # Require the shared source ID on all three ways.
            node = nodes[0]
            first, second, middle = 458167915, 80062578, 1315532647
            for wid in (first, second, middle):
                if any(current[wid].get(k) != by_id[wid].get(k)
                       for k in ('r', 'o', 'c', 'l', 'layer', 'tunnel')):
                    raise ValueError(f'road attributes changed for {wid}')
            points = by_id[middle]['p']
            if (by_id[first].get('endNode') != node or by_id[second].get('startNode') != node
                    or by_id[middle].get('interiorNodes') != [node] or len(points) != 3
                    or points[1] != current[first]['p'][-1] or points[1] != current[second]['p'][0]
                    or points[1] != by_id[first]['p'][-1] or points[1] != by_id[second]['p'][0]
                    or current[middle]['p'] not in (points, points[::2])):
                raise ValueError(f'Gurko shared vertex changed at {node}')
            current[middle]['crossing'] = {'node': node, 'incoming': first, 'outgoing': second}
            reviewed = {}
        elif nodes is not None:
            selected = set(nodes)
            if not selected or not selected.issubset(reviewed):
                raise ValueError('Specify reviewed junction node IDs only')
            reviewed = {node: ways for node, ways in reviewed.items() if node in selected}
        for node, (first, second) in reviewed.items():
            for wid in (first, second):
                old, new = current[wid], by_id[wid]
                if any(old.get(k) != new.get(k) for k in ('r', 'o', 'c', 'l', 'layer', 'tunnel')):
                    raise ValueError(f'road attributes changed for {wid}')
            if (by_id[first].get('endNode') != node or by_id[second].get('startNode') != node):
                raise ValueError(f'OSM endpoint identity missing or changed at {node}')
            points = by_id[first]['p']
            prev = current[first]['p']
            if (points[:-1] != prev[:-1] or math.dist(points[-1], prev[-1]) > .02 or
                    by_id[second]['p'] != current[second]['p'] or points[-1] != current[second]['p'][0]):
                raise ValueError(f'alignment changed at {node}')
            current[first]['p'] = points
        label = ('   Shared road endpoints (' + ', '.join(map(str, reviewed)) + '): '
                 if reviewed else f'   Shared interior node ({nodes[0]}): ')
    else:
        reviewed = {584384490: (157740235, 584384491), 584384498: (584384500,)}
        shared = {tuple(p) for way in fresh if not way['r'] for p in way['p']}
        for wid, approaches in reviewed.items():
            way, source = current[wid], by_id[wid]
            points = source['p']
            if not source['r'] or points[0] != points[-1]:
                raise ValueError(f'roundabout alignment changed for {wid}')
            for other in (wid, *approaches):
                if any(current[other].get(k) != by_id[other].get(k)
                       for k in ('r', 'o', 'c', 'l', 'layer', 'tunnel')):
                    raise ValueError(f'road attributes changed for {other}')
            for other in approaches:
                if not any(p in points and p in by_id[other]['p'] for p in current[other]['p']):
                    raise ValueError(f'missing shared vertex on {wid} and {other}')
            # A closed way can start between junctions. Simplify the arc
            # across that seam at the same tolerance as all other arcs.
            if tuple(points[0]) not in shared and len(points) > 4:
                seam = rdp([points[-2], points[0], points[1]], TOL / M_PER_TILE)
                if len(seam) == 2:
                    points = points[1:-1] + [points[1]]
            way['p'] = points
        label = '   Pirotska roundabout geometry (584384490, 584384498): '
    before = ''.join(line for line in before.splitlines(True) if not line.startswith(label))
    marker = '   Lane counts use OSM tags'
    if not endpoints and '   Shared road endpoints ' in before:
        marker = '   Shared road endpoints '
    before = before.replace(marker, label + stamp + '\n' + marker)
    body = json.dumps(roads, ensure_ascii=False, separators=(',', ':'))
    with open(dst, 'w', encoding='utf-8') as fh:
        fh.write(before + 'const SOFIA_ROADS = ' + body + ';\n' + after)


def crossing_ways(roads, source):
    """Same-grade drivable ways with an identified OSM source."""
    for r in roads:
        w = source.ways.get(r['i'])
        if not w or r['c'] in ('service', 'pedestrian') or r['r'] or r.get('layer') or r.get('tunnel'):
            continue
        tags = w['tags']
        if any(tags.get(k, 'no') not in ('no', '0') for k in ('bridge', 'tunnel', 'layer')):
            continue
        yield r, w


def through_crossings(roads, source):
    """A retained vertex on one road lies inside a simplified through link."""
    from collections import defaultdict
    from itertools import pairwise
    ends, through = defaultdict(list), defaultdict(list)
    for r, w in crossing_ways(roads, source):
        refs = w['nodes']
        if len(refs) < 2:
            continue
        for n in set(refs):
            if n not in source.nodes:
                continue
            x, y = to_tile(*source.nodes[n])
            if not (1 < x < 95 and 1 < y < 95):
                continue
            for i, (a, b) in enumerate(pairwise(r['p'])):
                dx, dy = b[0]-a[0], b[1]-a[1]
                length = math.hypot(dx, dy)
                if length < 1:
                    continue
                dx, dy = dx / length, dy / length
                # Use geometry to resolve reversed one-ways and board clipping.
                for side, point in enumerate((a, b)):
                    if math.hypot(x-point[0], y-point[1]) < .02:
                        ends[n].append((r['i'], i, side, dx, dy))
                pos = (x-a[0])*dx + (y-a[1])*dy
                if (n in refs[1:-1] and 1 < pos < length-1 and
                        abs((x-a[0])*dy-(y-a[1])*dx) < .05):
                    through[n].append((r['i'], i, dx, dy))
    result = []
    for n, links in sorted(through.items()):
        if len(links) != 1 or len(ends[n]) < 2:
            continue
        way, j, dx, dy = links[0]
        if any(arm[0] == way for arm in ends[n]):
            continue
        arm = max(ends[n], key=lambda a: abs(a[3]*dy-a[4]*dx))
        if abs(arm[3]*dy-arm[4]*dx) >= .95:
            result.append([n, *arm[:3], way, j])
    return result


def interior_crossings(roads, source):
    """Match through/through nodes lost to simplification. Never infer turns."""
    from collections import defaultdict
    from itertools import pairwise
    arms = defaultdict(list)
    for r, w in crossing_ways(roads, source):
        for n in set(w['nodes'][1:-1]):
            if n in source.nodes:
                arms[n].append(r)
    result = []
    for n, pair in sorted(arms.items()):
        if len(pair) != 2:
            continue
        x, y = to_tile(*source.nodes[n])
        if not (0 < x < 96 and 0 < y < 96):
            continue
        matches = []
        for r in pair:
            for i, ((ax, ay), (bx, by)) in enumerate(pairwise(r['p'])):
                dx, dy = bx - ax, by - ay
                length = math.hypot(dx, dy)
                if length < 2:
                    continue
                dx, dy = dx / length, dy / length
                s = (x - ax)*dx + (y - ay)*dy
                # Both queues must have space for a trailer and a stop margin.
                if 1 < s < length - 1 and abs((x-ax)*dy - (y-ay)*dx) < .10:
                    matches.append((r['i'], i, dx, dy))
        if len(matches) != 2 or matches[0][0] == matches[1][0]:
            continue
        a, b = matches
        if abs(a[2]*b[3] - a[3]*b[2]) < .95:
            continue
        result.append([n, a[0], a[1], b[0], b[1]])
    return result


def add_interior_crossings(src, dst):
    with open(dst, encoding='utf-8') as fh:
        data = fh.read().split('\n/* Shared interior crossings,', 1)[0]
    rows = json.JSONDecoder().raw_decode(data.split('const SOFIA_ROADS = ', 1)[1])[0]
    with osmium.io.Reader(src, osmium.osm.NOTHING) as reader:
        stamp = reader.header().get('osmosis_replication_timestamp') or 'unknown'
    source = Collector()
    source.apply_file(src)
    crossings = interior_crossings(rows, source)
    links = through_crossings(rows, source)
    if not crossings:
        raise ValueError('No matching interior crossings')
    with open(dst, 'w', encoding='utf-8') as fh:
        fh.write(data + '\n/* Shared interior crossings, OSM/ODbL ' + stamp +
                 '. Node, first way/segment, second way/segment. */\n')
        fh.write('const SOFIA_INTERIOR_CROSSINGS = [\n  ' +
                 ',\n  '.join(json.dumps(row) for row in crossings) + '\n];\n')
        fh.write('/* Node, approach way/segment/endpoint, through way/segment. */\n')
        fh.write('const SOFIA_THROUGH_CROSSINGS = [\n  ' +
                 ',\n  '.join(json.dumps(row) for row in links) + '\n];\n')


def main():
    if sys.argv[1:2] == ['--interior-crossings']:
        add_interior_crossings(sys.argv[2], sys.argv[3])
        return
    if sys.argv[1:2] == ['--levski-slip']:
        merge_junctions(sys.argv[2], sys.argv[3], slip=True)
        return
    if sys.argv[1:2] in (['--roundabouts'], ['--junctions']):
        endpoints = sys.argv[1] == '--junctions'
        nodes = [int(arg) for arg in sys.argv[4:]] if endpoints and len(sys.argv) > 4 else None
        merge_junctions(sys.argv[2], sys.argv[3], endpoints, nodes)
        return
    if sys.argv[1:2] == ['--metadata']:
        merge_metadata(sys.argv[2], sys.argv[3])
        return
    if sys.argv[1:2] == ['--grades']:
        def read(path):
            with open(path, encoding='utf-8') as fh:
                before, body = fh.read().split('const SOFIA_ROADS = ', 1)
            rows, after = body.split(';\n', 1)
            return before, json.loads(rows), after

        _, fresh, _ = read(sys.argv[2])
        by_id = {r['i']: r for r in fresh}
        before, roads, after = read(sys.argv[3])
        for road in roads:
            source = by_id.get(road['i'])
            if source and source['p'] == road['p']:
                for key in ('layer', 'tunnel'):
                    road.pop(key, None)
                    if key in source:
                        road[key] = source[key]
        body = json.dumps(roads, ensure_ascii=False, separators=(',', ':'))
        with open(sys.argv[3], 'w', encoding='utf-8') as fh:
            fh.write(before + 'const SOFIA_ROADS = ' + body + ';\n' + after)
        return
    include_levski = sys.argv[1:2] == ['--include-levski']
    if include_levski:
        if len(sys.argv) != 4:
            raise SystemExit('Specify an extract and a trial destination')
        del sys.argv[1]
    src = sys.argv[1] if len(sys.argv) > 1 else '/tmp/bg.osm.pbf'
    dst = sys.argv[2] if len(sys.argv) > 2 else os.path.join(
        os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'game/js/roads.js')
    if not os.path.exists(src):
        raise SystemExit('no extract at %s — see the docstring' % src)

    with osmium.io.Reader(src, osmium.osm.NOTHING) as reader:
        timestamp = reader.header().get('osmosis_replication_timestamp') or 'unknown'
    col = Collector(include_levski)
    col.apply_file(src, locations=True)

    # Preserve shared junction nodes when simplifying ways.
    uses = {}
    for w in col.ways.values():
        for nid in set(w['nodes']):
            uses[nid] = uses.get(nid, 0) + 1
    roads = []
    for wid, w in col.ways.items():
        pts = [to_tile(*col.nodes[i]) for i in w['nodes'] if i in col.nodes]
        if len(pts) < 2:
            continue
        if not any(-3 <= x <= 99 and -3 <= y <= 99 for x, y in pts):
            continue
        tags = w['tags']
        lanes, oneway, lane_source = lanes_of(tags)
        round_about = tags.get('junction') == 'roundabout' or (tags.get('junction') == 'circular' and oneway)
        ids = [nid for nid in w['nodes'] if nid in col.nodes]
        pieces, start = [], 0
        for i in range(1, len(ids)):
            if i == len(ids)-1 or uses.get(ids[i], 0) > 1:
                part = tidy([to_tile(*col.nodes[nid]) for nid in ids[start:i+1]], TOL / M_PER_TILE)
                pieces.extend(part if not pieces else part[1:])
                start = i
        if tags.get('oneway') == '-1':
            pieces.reverse()
            ids.reverse()
        roads.append({
            'i': wid, 'startNode': ids[0], 'endNode': ids[-1],
            **({'interiorNodes': ids[1:-1]} if wid in (1315532647, 253348562) else {}),
            **({'layer': int(tags['layer'])} if tags.get('layer', '').lstrip('-').isdigit() else {}),
            **({'tunnel': True} if tags.get('tunnel') == 'yes' else {}),
            'n': tags.get('name') or '',
            'c': tags.get('highway'),
            'l': lanes, 'laneSource': lane_source,
            'o': 1 if oneway else 0,
            'r': 1 if round_about else 0,
            'p': pieces,
        })

    bus = []
    stop_at = {}
    for r in col.routes:
        if not r['ref']:
            continue
        pts = []
        for wid in r['ways']:
            w = col.ways.get(wid)
            if not w:
                continue
            seg = [to_tile(*col.nodes[i]) for i in w['nodes'] if i in col.nodes]
            if not seg:
                continue
            if pts and math.hypot(seg[0][0] - pts[-1][0], seg[0][1] - pts[-1][1]) > \
                    math.hypot(seg[-1][0] - pts[-1][0], seg[-1][1] - pts[-1][1]):
                seg.reverse()
            pts.extend(seg)
        if len(pts) < 2:
            continue
        line = tidy(pts, TOL / M_PER_TILE * 2)
        if not any(-2 <= x <= 98 and -2 <= y <= 98 for x, y in line):
            continue
        stops = []
        for nid in r['stops']:
            if nid not in col.nodes:
                continue
            x, y = to_tile(*col.nodes[nid])
            if not (-2 <= x <= 98 and -2 <= y <= 98):
                continue
            name = col.names.get(nid, '')
            stops.append({'nodeId': nid, 'n': name, 'x': round(x, 2), 'y': round(y, 2)})
            key = (name, round(x), round(y))
            stop_at.setdefault(key, {'n': name, 'x': round(x, 2), 'y': round(y, 2), 'nums': set()})
            stop_at[key]['nums'].add(r['ref'])
        bus.append({
            'relationId': r['relationId'], 'mode': r['mode'],
            'n': r['ref'],
            't': r['to'] or r['name'],
            'c': r['colour'] or '',
            'p': line,
            's': stops,
        })

    bus.sort(key=lambda b: (len(b['n']), b['n']))
    stops = sorted(stop_at.values(), key=lambda s: (s['y'], s['x']))
    for s in stops:
        s['nums'] = sorted(s['nums'], key=lambda v: (len(v), v))

    write_network(dst, roads, bus, stops, 'Extract replication timestamp: ' + timestamp)


def write_network(dst, roads, bus, stops, provenance):
    named = sum(1 for r in roads if r['n'])
    rounds = sum(1 for r in roads if r['r'])
    head = '''\
'use strict';
/* ============================================================
   SofiaNights · the real streets
   Generated by tools/make-roads.py from the OpenStreetMap
   extract of Bulgaria (© OpenStreetMap contributors, ODbL).
   %s
   Lane counts use OSM tags or marked class defaults.
   Bus and trolleybus services retain OSM relation IDs.
   Projected onto the board with geo.js: 25 m to
   the tile, tile (48, 48) on the City Garden.
   %d ways (%d named), %d roundabouts, %d bus lines.
   Do not edit by hand — re-run the generator.
   ============================================================ */

''' % (provenance, len(roads), named, rounds, len(bus))

    body = ('const SOFIA_ROADS = ' + json.dumps(roads, ensure_ascii=False, separators=(',', ':')) +
            ';\n\n/* the bus and trolleybus lines that cross the board, with their numbers */\n'
            'const SOFIA_BUS = ' + json.dumps(bus, ensure_ascii=False, separators=(',', ':')) +
            ';\n\n/* every stop on the board, with the numbers that call there */\n'
            'const SOFIA_BUS_STOPS = ' + json.dumps(stops, ensure_ascii=False, separators=(',', ':')) +
            ';\n')

    with open(dst, 'w', encoding='utf-8') as fh:
        fh.write(head + body)
    print('ROADS %d ways, %d named, %d roundabouts, %d bus lines, %d stops -> %s (%d KB)' % (
        len(roads), named, rounds, len(bus), len(stops), dst, os.path.getsize(dst) // 1024))


if __name__ == '__main__':
    main()
