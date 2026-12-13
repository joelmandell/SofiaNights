"""Offline regression fixtures for clipping Sofia GTFS shapes."""
import runpy
from pathlib import Path

generator = runpy.run_path(str(Path(__file__).with_name("make-tram-routes.py")))
clip = generator["clip_runs"]
select = generator["select_paths"]
edge = generator["GRID"] + generator["MARGIN"]
assert clip([(-10, 4), (120, 4)]) == [[(-3, 4), (edge, 4)]]
assert clip([(105, 3), (105, 14)]) == []
assert clip([(7, 5), (7, 5), (7, 18)]) == [[(7, 5), (7, 18)]]
assert clip([(99, 99), (104, 100)]) == []
# A long straight chord past San Stefano used to lose its last in-board stop.
east = [(80.7, 32.01), (87, 32.44), (109.06, 33.78)]
for shape in (east, east[::-1]):
    run, = select([shape])
    assert max(x for x, _ in run) == edge
# Do not invent a vertical track between the two visits to the city.
loop = [(8, 10), (110, 10), (110, 22), (12, 22)]
assert select([loop, loop[::-1]]) == [
    [(8, 10), (edge, 10)], [(edge, 22), (12, 22)]]
print("Tram generator boundary and disconnected run checks passed")
