"""Extract only reviewed OSM relation fragments for the offline graph audit.

python3 tools/make-transit-source-review.py bulgaria-261209.osm.pbf > tools/transit-source-review.json
"""
import json
from pathlib import Path
import runpy
import sys

import osmium


def extract(src):
    with osmium.io.Reader(src, osmium.osm.NOTHING) as reader:
        stamp = reader.header().get('osmosis_replication_timestamp')
    if not stamp:
        raise ValueError('Missing OSM replication timestamp')
    # Negative IDs denote reverse travel on a two-way member.
    fragments = [
        ([16148335, 16148336, 16148340, 16350673, 20726379], [276767618, 673724111]),
        ([16364046], [1234144805, 22893221, 670304475]),
        ([20733709], [-670304475, -22893221, -1234144805]),
        ([16868617], [1248250644, 1239220395]),
        ([13973778, 13974505, 14156822, 14597380, 15066858, 16364046],
         [544840020, 544840019, 544840016, 946378367]),
    ]
    way_ids = {abs(w) for _, seq in fragments for w in seq}
    rel_ids = {r for ids, _ in fragments for r in ids}
    ways, relations = {}, []
    for w in osmium.FileProcessor(src, osmium.osm.WAY).with_filter(osmium.filter.IdFilter(list(way_ids))):
        tags = w.tags
        if tags.get('oneway') not in (None, 'yes', 'no') or tags.get('bridge') not in (None, 'no'):
            raise ValueError(f'Review changed alignment on {w.id}')
        ways[w.id] = dict(start=w.nodes[0].ref, end=w.nodes[-1].ref, one=tags.get('oneway') == 'yes',
                          layer=int(tags.get('layer', '0')), tunnel=tags.get('tunnel') == 'yes')
    for r in osmium.FileProcessor(src, osmium.osm.RELATION).with_filter(osmium.filter.IdFilter(list(rel_ids))):
        members = [(m.ref, m.role) if m.type == 'w' else None for m in r.members]
        for ids, seq in fragments:
            if r.id not in ids:
                continue
            expected = [(abs(w), '') for w in seq]
            starts = [i for i in range(len(members)) if members[i:i+len(seq)] == expected]
            if len(starts) != 1:
                raise ValueError(f'Review member order or roles for {r.id}')
            nodes = []
            for wid in seq:
                way = ways[abs(wid)]
                a, b = way['start'], way['end']
                if wid < 0:
                    if way['one']:
                        raise ValueError(f'Wrong-way member {wid}')
                    a, b = b, a
                if nodes and nodes[-1] != a:
                    raise ValueError(f'Broken join on {r.id}')
                nodes.append(b)
            relations.append(dict(id=r.id, line=r.tags['ref'], mode=r.tags['route'],
                                  member=starts[0], ways=seq))
    if len(relations) != sum(len(ids) for ids, _ in fragments):
        raise ValueError('Missing reviewed relation')
    project = runpy.run_path(str(Path(__file__).with_name('make-roads.py')))['to_tile']
    ids = {w[end] for end in ('start', 'end') for w in ways.values()}
    points = {}
    for node in osmium.FileProcessor(src, osmium.osm.NODE).with_filter(osmium.filter.IdFilter(list(ids))):
        points[node.id] = [round(x, 2) for x in project(node.location.lat, node.location.lon)]
    if set(points) != ids:
        raise ValueError('Missing source way endpoint')
    return dict(source='Bulgaria, © OpenStreetMap contributors, ODbL', timestamp=stamp,
                points=points, ways=ways, relations=relations)


if __name__ == '__main__':
    print(json.dumps(extract(sys.argv[1]), ensure_ascii=False, indent=2))
