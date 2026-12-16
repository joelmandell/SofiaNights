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
with tempfile.TemporaryDirectory() as folder:
    src, dst = Path(folder) / 'new.js', Path(folder) / 'existing.js'
    dst.write_bytes(network.read_bytes())

    def write_source():
        src.write_text('Extract replication timestamp: fixture\nconst SOFIA_ROADS = ' +
                       json.dumps(list(ways.values())) + ';\n', encoding='utf-8')

    write_source()
    merge(src, dst, True)
    once = dst.read_bytes()
    merge(src, dst, True)
    assert once == dst.read_bytes()
    merged, after = once.decode().split('const SOFIA_ROADS = ')[1].split(';\n', 1)
    assert after == tail and json.loads(merged) == list(ways.values())
    ways[22893221]['layer'] = 7
    write_source()
    try:
        merge(src, dst, True)
    except ValueError as exc:
        assert 'attributes changed' in str(exc)
    else:
        raise AssertionError('Changed grade was silently accepted')
    assert dst.read_bytes() == once
print('Shared road endpoints, grade validation and transit preservation passed')
