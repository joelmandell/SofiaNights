#!/usr/bin/env python3
"""Generate game/js/tramroutes.js from the official Sofia GTFS feed.

    python3 tools/make-tram-routes.py [--gtfs path/to/gtfs.zip]

The feed is published by the Sofia Urban Mobility Centre at
https://gtfs.sofiatraffic.bg/api/v1/static under CC-BY-4.0. We keep the real
route numbers, the real stop names and the real geometry, projected onto the
board with the same 25 m/tile projection the game uses (geo.js), so a tram in
the game runs down the street it runs down in Sofia.

Only the part of each route that crosses the board is kept, but the stop list
is kept whole so the line still reads as the line it is.
"""
import argparse
import csv
import hashlib
import io
import json
import math
import pathlib
import re
import sys
import urllib.request
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "game" / "js" / "tramroutes.js"
FEED = "https://gtfs.sofiatraffic.bg/api/v1/static"

# the board: 96 tiles of 25 m, tile (48, 48) on the City Garden (geo.js)
GRID = 96
M_PER_TILE = 25
ANCHOR = {"lat": 42.6930, "lon": 23.3280}
CX, CY = 48, 48
M_PER_DEG_LAT = 111320

# geometry is snapped to this lattice so routes that share a street share
# their track instead of drawing ten nearly identical ribbons
SNAP = 0.25
# how close (in tiles) a point has to be to the board to be kept
MARGIN = 3.0


def m_per_lon(lat):
    return M_PER_DEG_LAT * math.cos(math.radians(lat))


def to_tile(lat, lon):
    north = (lat - ANCHOR["lat"]) * M_PER_DEG_LAT
    east = (lon - ANCHOR["lon"]) * m_per_lon(ANCHOR["lat"])
    return (CX + east / M_PER_TILE, CY - north / M_PER_TILE)


def load_gtfs(path):
    if path:
        z = zipfile.ZipFile(path)
    else:
        sys.stderr.write("downloading %s\n" % FEED)
        raw = urllib.request.urlopen(FEED, timeout=120).read()
        z = zipfile.ZipFile(io.BytesIO(raw))

    def table(name):
        with z.open(name) as f:
            return list(csv.DictReader(io.TextIOWrapper(f, encoding="utf-8-sig")))

    return {n: table(n + ".txt") for n in
            ("routes", "trips", "stops", "stop_times", "shapes")}


def rdp(points, eps):
    """Douglas–Peucker, in tile units."""
    if len(points) < 3:
        return points
    ax, ay = points[0]
    bx, by = points[-1]
    dx, dy = bx - ax, by - ay
    span = math.hypot(dx, dy)
    worst, idx = -1.0, 0
    for i in range(1, len(points) - 1):
        px, py = points[i]
        if span < 1e-9:
            d = math.hypot(px - ax, py - ay)
        else:
            d = abs(dy * px - dx * py + bx * ay - by * ax) / span
        if d > worst:
            worst, idx = d, i
    if worst <= eps:
        return [points[0], points[-1]]
    left = rdp(points[:idx + 1], eps)
    right = rdp(points[idx:], eps)
    return left[:-1] + right


def clip(points):
    """Keep the run of points that passes near the board (with a margin)."""
    keep = []
    for p in points:
        x, y = p
        near = -MARGIN <= x <= GRID + MARGIN and -MARGIN <= y <= GRID + MARGIN
        keep.append((p, near))
    runs, cur = [], []
    for p, near in keep:
        if near:
            if not cur and runs and p == runs[-1][-1]:
                pass
            cur.append(p)
        else:
            if len(cur) > 1:
                runs.append(cur)
            cur = []
    if len(cur) > 1:
        runs.append(cur)
    if not runs:
        return []
    # the longest run is the part of the line that crosses the city centre
    return max(runs, key=lambda r: sum(math.dist(r[i], r[i + 1]) for i in range(len(r) - 1)))


def snap(points):
    out = []
    for x, y in points:
        q = (round(x / SNAP) * SNAP, round(y / SNAP) * SNAP)
        if not out or q != out[-1]:
            out.append(q)
    return out


def length(points):
    return sum(math.dist(points[i], points[i + 1]) for i in range(len(points) - 1))


def western_edge(base, archive):
    """Match only known clipped tips. Keep every other run and platform intact."""
    source = base.read_text(encoding="utf-8").split("const TRAM_ROUTES = ", 1)[1].split(";\n", 1)[0]
    routes = json.loads(re.sub(r'([,{])(id|num|name|color|paths|stops):', r'\1"\2":', source))
    bindings = {("TM51", False): "TM218", ("TM40", False): "TM1762",
                ("TM40", True): "TM1761", ("TM25", True): "TM85"}
    shapes = {key: [] for key in bindings.values()}
    with zipfile.ZipFile(archive) as z:
        def rows(name):
            with z.open(name + ".txt") as fh:
                yield from csv.DictReader(io.TextIOWrapper(fh, encoding="utf-8-sig"))
        trips = {(t["route_id"], t["shape_id"]) for t in rows("trips")}
        for row in rows("shapes"):
            key = row["shape_id"]
            if key in shapes:
                point = to_tile(float(row["shape_pt_lat"]), float(row["shape_pt_lon"]))
                shapes[key].append((int(row["shape_pt_sequence"]), point))
    for (rid, incoming), sid in bindings.items():
        if (rid, sid) not in trips:
            raise ValueError(f"{rid} no longer serves {sid}")
        tip = [1.75, 43.5 if incoming else 43.25]
        matches = [p for r in routes if r["id"] == rid for p in r["paths"]
                   if p[0 if incoming else -1] == tip and [3.25, 42.5] in p]
        ordered = [point for _, point in sorted(shapes[sid], reverse=incoming)]
        edges = [(a, b) for a, b in zip(ordered, ordered[1:])
                 if b[0] < 0 < a[0] and math.dist(tip, a) < .18]
        if len(matches) != 1 or len(edges) != 1:
            raise ValueError(f"unmatched west edge {sid}")
        a, b = edges[0]
        y = a[1] + (b[1]-a[1])*a[0]/(a[0]-b[0])
        if not 44 < y < 45:
            raise ValueError(f"unexpected boundary {sid}")
        path = matches[0]
        path.insert(0 if incoming else len(path), [0, round(y, 3)])
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    write_routes(routes, None, f"   Western boundary only: TM218/TM1762/TM1761/TM85, GTFS SHA-256 {digest}\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gtfs", help="a downloaded gtfs zip (default: fetch the feed)")
    ap.add_argument("--preview", help="write a preview svg here")
    ap.add_argument("--western-edge", type=pathlib.Path,
                    help="preserve bundled geometry and restore verified Macedonia Square crossings")
    args = ap.parse_args()
    if args.western_edge:
        if not args.gtfs:
            ap.error("--western-edge requires --gtfs")
        western_edge(args.western_edge, pathlib.Path(args.gtfs))
        return

    g = load_gtfs(args.gtfs)
    stops = {s["stop_id"]: s for s in g["stops"]}
    tram_routes = [r for r in g["routes"] if r["route_type"] == "0"]

    shapes = {}
    for s in g["shapes"]:
        shapes.setdefault(s["shape_id"], []).append(
            (int(s["shape_pt_sequence"]), float(s["shape_pt_lat"]), float(s["shape_pt_lon"])))
    for k in shapes:
        shapes[k].sort()
        shapes[k] = [(lat, lon) for _, lat, lon in shapes[k]]

    trips_by_route = {}
    for t in g["trips"]:
        trips_by_route.setdefault(t["route_id"], []).append(t)

    times_by_trip = {}
    for st in g["stop_times"]:
        times_by_trip.setdefault(st["trip_id"], []).append(
            (int(st["stop_sequence"]), st["stop_id"]))
    for k in times_by_trip:
        times_by_trip[k].sort()

    routes = []
    for r in tram_routes:
        trips = trips_by_route.get(r["route_id"], [])
        # the trip with the most stops is the full line; its shape is the line
        best = max(trips, key=lambda t: len(times_by_trip.get(t["trip_id"], []))) if trips else None
        if not best:
            continue
        seq = times_by_trip.get(best["trip_id"], [])
        stop_list = []
        for _, sid in seq:
            s = stops.get(sid)
            if not s:
                continue
            x, y = to_tile(float(s["stop_lat"]), float(s["stop_lon"]))
            if not (-MARGIN <= x <= GRID + MARGIN and -MARGIN <= y <= GRID + MARGIN):
                continue
            stop_list.append({"n": s["stop_name"].strip(), "x": round(x, 2), "y": round(y, 2)})

        # every shape this route uses, longest first: the two directions
        seen, cand = set(), []
        for t in trips:
            sid = t.get("shape_id")
            if not sid or sid in seen or sid not in shapes:
                continue
            seen.add(sid)
            pts = [to_tile(lat, lon) for lat, lon in shapes[sid]]
            pts = clip(rdp(pts, 0.06))
            if len(pts) < 2 or length(pts) < 4:
                continue
            cand.append(snap(pts))
        if not cand:
            continue
        cand.sort(key=length, reverse=True)
        paths = [cand[0]]
        for p in cand[1:]:
            if length(p) < length(paths[0]) * 0.6:
                continue
            # a second direction that is not the same line backwards
            rev = list(reversed(paths[0]))
            if len(p) == len(rev) and all(math.dist(a, b) < 0.4 for a, b in zip(p, rev)):
                continue
            if len(p) > 2 and all(min(math.dist(a, b) for b in paths[0]) < 0.3 for a in p[::4]):
                continue
            paths.append(p)
            if len(paths) == 2:
                break

        routes.append({
            "id": r["route_id"],
            "num": r["route_short_name"],
            "name": r["route_long_name"].strip(),
            "color": "#" + (r.get("route_color") or "F7941D"),
            "paths": [[[round(x, 2), round(y, 2)] for x, y in p] for p in paths],
            "stops": stop_list,
        })

    routes.sort(key=lambda r: (len(r["num"]), r["num"]))

    write_routes(routes, args.preview)


def write_routes(routes, preview, provenance=""):
    # every distinct rail edge, so ten lines down one boulevard draw one track
    edges = {}
    for r in routes:
        for p in r["paths"]:
            for i in range(len(p) - 1):
                a, b = tuple(p[i]), tuple(p[i + 1])
                if a == b:
                    continue
                key = (a, b) if a < b else (b, a)
                edges.setdefault(key, set()).add(r["num"])
    rails = [[list(a), list(b), sorted(v)] for (a, b), v in edges.items()]

    # a stop shared by three lines is one stop with three numbers on the sign
    stop_map = {}
    for r in routes:
        for s in r["stops"]:
            key = (round(s["x"] / 0.5), round(s["y"] / 0.5))
            e = stop_map.setdefault(key, {"n": s["n"], "x": s["x"], "y": s["y"], "nums": set()})
            e["nums"].add(r["num"])
    stop_out = [{"n": v["n"], "x": v["x"], "y": v["y"], "nums": sorted(v["nums"])}
                for v in stop_map.values()]

    body = ",\n".join(
        "  {id:%s,num:%s,name:%s,color:%s,paths:%s,stops:%s}" % (
            json.dumps(r["id"], ensure_ascii=False),
            json.dumps(r["num"], ensure_ascii=False),
            json.dumps(r["name"], ensure_ascii=False),
            json.dumps(r["color"]),
            json.dumps(r["paths"], ensure_ascii=False),
            json.dumps(r["stops"], ensure_ascii=False),
        ) for r in routes)

    OUT.write_text(
        "'use strict';\n"
        "/* ============================================================\n"
        "   SofiaNights · the tram network\n"
        "   Generated by tools/make-tram-routes.py from the Sofia GTFS feed\n"
        "   (gtfs.sofiatraffic.bg, Център за градска мобилност, CC-BY-4.0).\n"
        "   Route numbers, stop names and geometry are the real ones,\n"
        "   projected onto the board with geo.js: 25 m to the tile, tile\n"
        "   (48, 48) on the City Garden. Only the part of each line that\n"
        "   crosses the board is kept.\n" + provenance +
        "   Do not edit by hand — re-run the generator.\n"
        "   ============================================================ */\n\n"
        "const TRAM_ROUTES = [\n" + body + "\n];\n\n"
        "/* one entry per distinct piece of track, so lines that share a street\n"
        "   share a rail */\n"
        "const TRAM_RAILS = " + json.dumps(rails, ensure_ascii=False) + ";\n\n"
        "/* every platform on the board, with the numbers that call there */\n"
        "const TRAM_STOPS = " + json.dumps(stop_out, ensure_ascii=False) + ";\n",
        encoding="utf-8")

    print("%d routes, %d rail edges, %d stops -> %s" %
          (len(routes), len(rails), len(stop_out), OUT))
    for r in routes:
        print("  %-4s %-52s %d paths, %d stops" %
              (r["num"], r["name"][:52], len(r["paths"]), len(r["stops"])))

    if preview:
        w = h = 900
        out = ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d">' % (w, h),
               '<rect width="100%" height="100%" fill="#12161c"/>']
        for (a, b), nums in edges.items():
            out.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="#8fd0ff" stroke-width="1.2" opacity=".5"/>'
                       % (a[0] / GRID * w, a[1] / GRID * h, b[0] / GRID * w, b[1] / GRID * h))
        for s in stop_out:
            out.append('<circle cx="%.1f" cy="%.1f" r="2.4" fill="#ffd166"/>'
                       % (s["x"] / GRID * w, s["y"] / GRID * h))
        out.append("</svg>")
        pathlib.Path(preview).write_text("\n".join(out))
        print("preview -> %s" % preview)


if __name__ == "__main__":
    main()
