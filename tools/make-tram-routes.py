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


def clip_runs(points):
    """Clip segments before simplification, retaining disconnected visits."""
    runs, run = [], []
    low, high = -MARGIN, GRID + MARGIN
    for a, b in zip(points, points[1:]):
        if a == b:
            continue
        start, end = 0.0, 1.0
        for x, y in zip(a, b):
            if x == y:
                if not low <= x <= high:
                    end = -1
                continue
            t, u = (low-x)/(y-x), (high-x)/(y-x)
            start, end = max(start, min(t, u)), min(end, max(t, u))
        if start < end:
            def at(t):
                return tuple(x + t*(y-x) for x, y in zip(a, b))
            if not run:
                run = [at(start)]
            run.append(at(end))
        if end < 1 or start >= end:
            if run:
                runs.append(run)
            run = []
    if run:
        runs.append(run)
    return runs


def select_paths(shapes):
    """Retain every run of a selected shape as a separate polyline."""
    candidates = []
    for shape in shapes:
        runs = [snap(rdp(run, .06)) for run in clip_runs(shape)]
        runs = [run for run in runs if len(run) > 1 and length(run) > 0]
        if sum(map(length, runs)) >= 4:
            candidates.append(runs)
    candidates.sort(key=lambda runs: sum(map(length, runs)), reverse=True)
    if not candidates:
        return []
    first = candidates[0]
    for runs in candidates[1:]:
        if sum(map(length, runs)) < sum(map(length, first)) * .6:
            break
        if len(runs) == len(first) and all(
                len(p) == len(q) and all(math.dist(a, b) < .4 for a, b in zip(p, reversed(q)))
                for p, q in zip(runs, reversed(first))):
            continue
        extra = [p for p in runs if p not in first]
        if not extra:
            continue
        if all(any(len(p) > 2 and all(min(math.dist(a, b) for b in q) < .3
                                     for a in p[::4] + [p[-1]]) for q in first)
               for p in extra):
            continue
        return first + extra
    return first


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


def eastern_edge(base, archive):
    """Recover the San Stefano approaches using directed GTFS segments."""
    text = base.read_text(encoding="utf-8")
    source = text.split("const TRAM_ROUTES = ", 1)[1].split(";\n", 1)[0]
    routes = json.loads(re.sub(r'([,{])(id|num|name|color|paths|stops):', r'\1"\2":', source))
    bindings = {"TM20": ("TM8", "TM652"), "TM56": ("TM32", "TM31"), "TM22": ("TM4", "TM3")}
    shapes = {sid: [] for pair in bindings.values() for sid in pair}
    with zipfile.ZipFile(archive) as z:
        def rows(name):
            with z.open(name + ".txt") as fh:
                yield from csv.DictReader(io.TextIOWrapper(fh, encoding="utf-8-sig"))
        trips = {(t["route_id"], t["shape_id"]) for t in rows("trips")}
        for row in rows("shapes"):
            sid = row["shape_id"]
            if sid in shapes:
                point = to_tile(float(row["shape_pt_lat"]), float(row["shape_pt_lon"]))
                shapes[sid].append((int(row["shape_pt_sequence"]), point))
    for rid, pair in bindings.items():
        route, = [r for r in routes if r["id"] == rid]
        for incoming, sid in enumerate(pair):
            if (rid, sid) not in trips:
                raise ValueError(f"{rid} no longer serves {sid}")
            path, = [p for p in route["paths"] if math.dist(p[0 if incoming else -1], (80.75, 32)) < .3]
            tip = path[0 if incoming else -1]
            ordered = [point for _, point in sorted(shapes[sid], reverse=bool(incoming))]
            index = min(range(len(ordered)), key=lambda i: math.dist(ordered[i], tip))
            run = clip_runs(ordered[index:])[0]
            if math.dist(run[0], tip) > .18 or run[-1][0] < GRID or any(
                    not 31.7 < y < 34 for x, y in run):
                raise ValueError(f"unmatched east edge {sid}")
            a, b = next((a,b) for a,b in zip(run,run[1:]) if a[0] < GRID <= b[0])
            y = a[1] + (b[1]-a[1])*(GRID-a[0])/(b[0]-a[0])
            # All three incoming shapes share the same GTFS bend.
            # Use its snapped vertex once so the rail index shares one edge.
            if incoming:
                bend = min(run, key=lambda p: math.dist(p, (81, 32)))
                if snap([bend]) != [(81, 32)]:
                    raise ValueError(f"unmatched bend {sid}")
                path[0] = [81, 32]
            path.insert(0 if incoming else len(path), [GRID, round(y, 3)])
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    prior = "".join(line for line in text.splitlines(True) if "GTFS SHA-256" in line)
    write_routes(routes, None, prior + f"   Eastern boundary only: TM8/TM652/TM32/TM31/TM4/TM3, GTFS SHA-256 {digest}\n")


def northern_edge(base, archive):
    """Continue the Botev chords past Pirotska to the northern boundary."""
    text = base.read_text(encoding="utf-8")
    source = text.split("const TRAM_ROUTES = ", 1)[1].split(";\n", 1)[0]
    routes = json.loads(re.sub(r'([,{])(id|num|name|color|paths|stops):', r'\1"\2":', source))
    bindings = {"TM32": ("TM1162", "TM1798"), "TM30": ("TM1298", "TM1299"),
                "TM33": ("TM258",)}
    shapes = {sid: [] for pair in bindings.values() for sid in pair}
    with zipfile.ZipFile(archive) as z:
        def rows(name):
            with z.open(name + ".txt") as fh:
                yield from csv.DictReader(io.TextIOWrapper(fh, encoding="utf-8-sig"))
        trips = {(t["route_id"], t["shape_id"]) for t in rows("trips")}
        for row in rows("shapes"):
            sid = row["shape_id"]
            if sid in shapes:
                point = to_tile(float(row["shape_pt_lat"]), float(row["shape_pt_lon"]))
                shapes[sid].append((int(row["shape_pt_sequence"]), point))
    for rid, pair in bindings.items():
        route, = [r for r in routes if r["id"] == rid]
        for incoming, sid in enumerate(pair):
            if (rid, sid) not in trips:
                raise ValueError(f"{rid} no longer serves {sid}")
            tip = [6.25 if incoming else 6.5, 27.75]
            path, = [p for p in route["paths"] if p[0 if incoming else -1] == tip]
            ordered = [point for _, point in sorted(shapes[sid], reverse=bool(incoming))]
            index = min(range(len(ordered)), key=lambda i: math.dist(ordered[i], tip))
            run = ordered[index:]
            a, b = next((a,b) for a,b in zip(run,run[1:]) if a[1] > 0 >= b[1])
            x = a[0] - a[1]*(b[0]-a[0])/(b[1]-a[1])
            # Both directions are nearly straight between the clipped tip
            # and the boundary. Reject changed alignments before simplifying.
            if math.dist(run[0], tip) > .18 or not 12 < x < 13 or any(
                    abs(u - x - (tip[0]-x)*v/tip[1]) > .19
                    for u,v in run[:run.index(b)]):
                raise ValueError(f"unmatched northern crossing {sid}")
            path.insert(0 if incoming else len(path), [round(x/SNAP)*SNAP, 0])
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    prior = "".join(line for line in text.splitlines(True) if "GTFS SHA-256" in line)
    write_routes(routes, None, prior + f"   Northern boundary only: TM1162/TM1798/TM1298/TM1299/TM258, GTFS SHA-256 {digest}\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gtfs", help="a downloaded gtfs zip (default: fetch the feed)")
    ap.add_argument("--preview", help="write a preview svg here")
    ap.add_argument("--western-edge", type=pathlib.Path,
                    help="preserve bundled geometry and restore verified Macedonia Square crossings")
    ap.add_argument("--eastern-edge", type=pathlib.Path,
                    help="preserve bundled geometry and restore San Stefano crossings")
    ap.add_argument("--northern-edge", type=pathlib.Path,
                    help="restore Botev crossings via Pirotska")
    args = ap.parse_args()
    if args.northern_edge:
        if not args.gtfs or args.western_edge or args.eastern_edge:
            ap.error("--northern-edge requires --gtfs and a single boundary")
        northern_edge(args.northern_edge, pathlib.Path(args.gtfs))
        return
    if args.eastern_edge:
        if not args.gtfs or args.western_edge:
            ap.error("--eastern-edge requires --gtfs and a single boundary")
        eastern_edge(args.eastern_edge, pathlib.Path(args.gtfs))
        return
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
        shape_ids = dict.fromkeys(t.get("shape_id") for t in trips)
        paths = select_paths([to_tile(lat, lon) for lat, lon in shapes[sid]]
                             for sid in shape_ids if sid and sid in shapes)
        if not paths:
            continue

        routes.append({
            "id": r["route_id"],
            "num": r["route_short_name"],
            "name": r["route_long_name"].strip(),
            "color": "#" + (r.get("route_color") or "F7941D"),
            "paths": [[[round(x, 2), round(y, 2)] for x, y in p] for p in paths],
            "stops": stop_list,
        })

    routes.sort(key=lambda r: (len(r["num"]), r["num"]))

    provenance = ""
    if args.gtfs:
        digest = hashlib.sha256(pathlib.Path(args.gtfs).read_bytes()).hexdigest()
        provenance = f"   GTFS SHA-256 {digest}\n"
    write_routes(routes, args.preview, provenance)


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
