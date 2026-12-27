"""Offline regression for closely spaced OSM vertices on Sofia roads."""
import json
from pathlib import Path
import runpy
import sys
import tempfile
from types import SimpleNamespace
from unittest.mock import patch

# Projection and merging do not read PBFs. Only class declaration needs pyosmium.
with patch.dict(sys.modules, osmium=SimpleNamespace(SimpleHandler=object)):
    generator = runpy.run_path(str(Path(__file__).with_name('make-roads.py')))
tidy = generator['tidy']
merge = generator['merge_junctions']
start, sample, shared = (54.165294, 25.009303), (54.146639, 24.877055), (54.145657, 24.872602)
for points in [[start, sample, shared], [shared, sample, start], [sample, shared]]:
    expected = [[round(x, 2), round(y, 2)] for x, y in (points[0], points[-1])]
    assert tidy(points, .08) == expected
assert tidy([], .08) == []
assert tidy([(1, 2), (1.001, 2)], .08) == [[1, 2]]
assert tidy([shared, shared], .08) == [[54.15, 24.87]]

network = Path(__file__).parents[1] / 'game/js/roads.js'
_, body = network.read_text(encoding='utf-8').split('const SOFIA_ROADS = ')
rows, tail = body.split(';\n', 1)
ways = {w['i']: w for w in json.loads(rows)}
pairs = [(276767618, 603512959), (685562224, 1239365075), (1225654671, 1225654668),
         (1234144805, 22893221), (1248250644, 1239220395)]
for a, b in pairs:
    ways[a]['p'][-1] = ways[b]['p'][0]
# Match the independent source extract evidence, not just projected coordinates.
source_ways = {wid: dict(w) for wid, w in ways.items()}
for node, (a, b) in zip([125290062, 6304355074, 11366269640, 11453825143, 11512178739], pairs):
    source_ways[a]['endNode'] = source_ways[b]['startNode'] = node
with tempfile.TemporaryDirectory() as folder:
    src, dst = Path(folder) / 'new.js', Path(folder) / 'existing.js'
    dst.write_bytes(network.read_bytes())

    def write_source():
        src.write_text('Extract replication timestamp: fixture\nconst SOFIA_ROADS = ' +
                       json.dumps(list(source_ways.values())) + ';\n', encoding='utf-8')

    write_source()
    # A partial import must not move any other junction, even if its
    # source endpoints have changed since the bundled snapshot.
    original = json.loads(rows)
    for way in original:
        if way['i'] in (276767618, 1248250644):
            way['p'][-1][0] = round(way['p'][-1][0] - .005, 3)
    dst.write_text(network.read_text(encoding='utf-8').replace(rows, json.dumps(original)),
                   encoding='utf-8')
    merge(src, dst, True, [11512178739])
    partial = dst.read_bytes()
    text = partial.decode()
    assert 'Shared road endpoints (11512178739): fixture' in text
    data, suffix = text.split('const SOFIA_ROADS = ')[1].split(';\n', 1)
    assert suffix == tail
    assert json.loads(data) == [ways[1248250644] if w['i'] == 1248250644 else w for w in original]
    merge(src, dst, True, [11512178739])
    assert dst.read_bytes() == partial
    for invalid in ([], [11512178739, 999]):
        try:
            merge(src, dst, True, invalid)
        except ValueError as exc:
            assert 'reviewed junction' in str(exc)
        else:
            raise AssertionError('Unreviewed junction set accepted')
        assert dst.read_bytes() == partial
    dst.write_bytes(network.read_bytes())
    merge(src, dst, True)
    once = dst.read_bytes()
    merge(src, dst, True)
    assert once == dst.read_bytes()
    merged, after = once.decode().split('const SOFIA_ROADS = ')[1].split(';\n', 1)
    assert after == tail and json.loads(merged) == list(ways.values())
    source_ways[22893221]['startNode'] = 123
    write_source()
    try:
        merge(src, dst, True)
    except ValueError as exc:
        assert 'endpoint identity' in str(exc)
    else:
        raise AssertionError('Rounded coordinates cannot establish an OSM junction')
    assert dst.read_bytes() == once
    source_ways[22893221]['startNode'] = 11453825143
    source_ways[22893221]['layer'] = 7
    write_source()
    try:
        merge(src, dst, True)
    except ValueError as exc:
        assert 'attributes changed' in str(exc)
    else:
        raise AssertionError('Changed grade was silently accepted')
    assert dst.read_bytes() == once
    # The crossing on Gurko was simplified out of the original link.
    node = 119081321
    source_ways[458167915]['endNode'] = source_ways[80062578]['startNode'] = node
    middle = source_ways[1315532647]
    middle['interiorNodes'] = [node]
    middle['p'] = [middle['p'][0], source_ways[80062578]['p'][0], middle['p'][-1]]
    previous = json.loads(rows)
    for way in previous:
        if way['i'] == 1315532647:
            way['p'] = middle['p'][::2]
    dst.write_text(network.read_text(encoding='utf-8').replace(rows, json.dumps(previous)), encoding='utf-8')
    write_source()
    merge(src, dst, True, [node])
    once = dst.read_bytes()
    data, suffix = once.decode().split('const SOFIA_ROADS = ')[1].split(';\n', 1)
    assert suffix == tail
    assert json.loads(data) == [dict(w, crossing={'node': node, 'incoming': 458167915, 'outgoing': 80062578}) if w['i'] == 1315532647 else w for w in previous]
    merge(src, dst, True, [node])
    assert dst.read_bytes() == once
    middle['interiorNodes'] = [node + 1]
    write_source()
    try:
        merge(src, dst, True, [node])
    except ValueError as exc:
        assert 'shared vertex' in str(exc)
    else:
        raise AssertionError('Gurko must share a source node with September 6th')
    assert dst.read_bytes() == once
    # Verify both source identities and the southbound exit on Rozova
    # Dolina. Rounded coordinates alone must not open the junction.
    node = 3423797817
    source_ways[20270542]['endNode'] = node
    source = source_ways[253348562]
    source['interiorNodes'] = [6426880816, node, 1699508839, 14041171409]
    assert source['p'][1] == ways[20270542]['p'][-1]
    previous = json.loads(rows)
    for way in previous:
        if way['i'] == 253348562:
            way['p'] = way['p'][::3]
            del way['exitNode']
    dst.write_text(network.read_text(encoding='utf-8').replace(rows, json.dumps(previous)), encoding='utf-8')
    write_source()
    merge(src, dst, True, [node])
    once = dst.read_bytes()
    data, suffix = once.decode().split('const SOFIA_ROADS = ')[1].split(';\n', 1)
    assert suffix == tail and json.loads(data) == json.loads(rows)
    merge(src, dst, True, [node])
    assert dst.read_bytes() == once
    for way, field, invalid in [(source, 'interiorNodes', []), (source_ways[20270542], 'endNode', node+1),
                                (source, 'o', 0), (source, 'p', list(reversed(source['p'])))]:
        before = way[field]
        way[field] = invalid
        write_source()
        try:
            merge(src, dst, True, [node])
        except ValueError:
            pass
        else:
            raise AssertionError('Changed Akatsia exit accepted')
        assert dst.read_bytes() == once
        way[field] = before
print('Shared road endpoints, grade validation and transit preservation passed')

# A plan-view crossing alone says nothing about shared right of way.
interior = generator['interior_crossings']
roads = [dict(i=1,c='primary',r=0,p=[[40,48],[55,48]]),
         dict(i=2,c='secondary',r=0,p=[[48,42],[48,55]])]
source = SimpleNamespace(ways={1:dict(nodes=[1,7,2], tags={}), 2:dict(nodes=[3,7,4], tags={})},
                         nodes={7:generator['ANCHOR']})
assert interior(roads,source)==[[7,1,0,2,0]]
for tag in ['bridge','tunnel','layer']:
    source.ways[1]['tags']={tag:'1'}
    assert not interior(roads,source)
source.ways[1]['tags']={}
source.ways[2]['nodes']=[3,8,4]
assert not interior(roads,source)

# Distinguish a preserved T/merge vertex from a mere visual intersection.
through = generator['through_crossings']
roads = [dict(i=1,c='primary',r=0,p=[[40,48],[55,48]]),
         dict(i=2,c='secondary',r=0,p=[[48,42],[48,48]]),
         dict(i=3,c='secondary',r=0,p=[[48,48],[48,57]])]
source = SimpleNamespace(ways={1:dict(nodes=[1,7,2], tags={}), 2:dict(nodes=[3,7], tags={}),
                               3:dict(nodes=[7,4], tags={})}, nodes={7:generator['ANCHOR']})
assert through(roads, source)==[[7,2,0,1,1,0]]
source.ways[1]['tags']={'bridge':'yes'}
assert not through(roads, source)
source.ways[1]['tags']={}
source.ways[1]['nodes']=[1,8,2]
assert not through(roads, source)
