#!/usr/bin/env python3
"""Build a bounded city-route direction index from an official GTFS archive.

The index supplements actual GTFS-RT positions; it never creates vehicles.
It is intentionally a separate, refreshable artefact from static map geometry.
"""
import argparse
import base64
import gzip
import csv
import hashlib
import io
import json
import math
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
import zipfile

MODES = {"0", "3", "11"}
MAX_ARCHIVE = 60 * 1024 * 1024
MAX_ENTRY = 300 * 1024 * 1024
MAX_TRIPS = 100_000
MAX_DAYS = 400

def day(value):
    return datetime.strptime(value, "%Y%m%d").date()

def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False)

def build(city, archive, generated):
    if len(archive) > MAX_ARCHIVE:
        raise ValueError("GTFS archive exceeds permitted size")
    routes = city["routes"]
    geometry = hashlib.sha256(compact(routes).encode("utf-8")).hexdigest()
    bundled = {}
    for i, route in enumerate(routes):
        if route[0] in MODES and len(route) >= 6:
            # Identically oriented duplicate geometry is semantically equivalent.
            bundled.setdefault(tuple(route), i)
    with zipfile.ZipFile(io.BytesIO(archive)) as feed:
        files = {}
        for entry in feed.infolist():
            name = Path(entry.filename).name
            if name in files:
                raise ValueError("Duplicate GTFS entry")
            files[name] = entry

        def rows(name, optional=False):
            entry = files.get(name + ".txt")
            if entry is None and optional:
                return iter(())
            if entry is None or entry.file_size > MAX_ENTRY:
                raise ValueError("Missing or oversized GTFS table: " + name)
            return csv.DictReader(io.TextIOWrapper(feed.open(entry), encoding="utf-8-sig"))

        info = next(rows("feed_info"))
        start, end = day(info["feed_start_date"]), day(info["feed_end_date"])
        count = (end - start).days + 1
        if not 1 <= count <= MAX_DAYS:
            raise ValueError("Unsupported GTFS validity span")
        days = [start + timedelta(days=n) for n in range(count)]
        services = {}
        weekdays = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")
        for row in rows("calendar", optional=True):
            if row["service_id"] in services:
                raise ValueError("Duplicate service calendar")
            first, last = day(row["start_date"]), day(row["end_date"])
            services[row["service_id"]] = {i for i, d in enumerate(days)
                if first <= d <= last and row[weekdays[d.weekday()]] == "1"}
        exceptions = set()
        for row in rows("calendar_dates", optional=True):
            exception_key = (row["service_id"], row["date"])
            if exception_key in exceptions:
                raise ValueError("Duplicate calendar exception")
            exceptions.add(exception_key)
            index = (day(row["date"]) - start).days
            if not 0 <= index < count:
                continue
            active = services.setdefault(row["service_id"], set())
            if row["exception_type"] == "1":
                active.add(index)
            elif row["exception_type"] == "2":
                active.discard(index)
            else:
                raise ValueError("Invalid calendar exception")

        line = {r["route_id"]: (r["route_type"], r["route_short_name"]) for r in rows("routes")}
        shapes = {}
        for row in rows("shapes"):
            lon, lat = float(row["shape_pt_lon"]), float(row["shape_pt_lat"])
            if not math.isfinite(lon) or not math.isfinite(lat):
                raise ValueError("Nonfinite shape coordinate")
            x = round((lon - 23.328) * 111320 * math.cos(math.radians(42.693)))
            y = round((42.693 - lat) * 111320)
            shapes.setdefault(row["shape_id"], []).append((int(row["shape_pt_sequence"]), x, y))
        matches = {}
        trips = {}
        ambiguous = set()
        for number, row in enumerate(rows("trips"), 1):
            if number > MAX_TRIPS:
                raise ValueError("Too many trip rows")
            route_id, trip_id, shape_id = row["route_id"], row["trip_id"], row["shape_id"]
            pair = (route_id, trip_id)
            if pair in trips or pair in ambiguous:
                trips.pop(pair, None)
                ambiguous.add(pair)
                continue
            route = line.get(route_id)
            if not route or route[0] not in MODES or not shape_id:
                continue
            if len(trip_id) > 1024 or len(route_id) > 80 or not trip_id or not route_id:
                continue
            shape_key = (route_id, shape_id)
            if shape_key not in matches:
                points = sorted(shapes.get(shape_id, []))
                coords = tuple(v for _, x, y in points for v in (x, y))
                matches[shape_key] = bundled.get((*route, *coords))
            shape = matches[shape_key]
            service = row["service_id"]
            if shape is None or not services.get(service):
                # Remember an unresolved duplicate so a later row cannot
                # convert a conflicting identity into an apparently valid one.
                ambiguous.add(pair)
                continue
            trips[pair] = (shape, service)
            if len(trips) + len(ambiguous) > MAX_TRIPS:
                raise ValueError("Too many trip identities")

    service_ids = sorted({service for _, service in trips.values()})
    service_number = {service: i for i, service in enumerate(service_ids)}
    def ranges(values):
        result = []
        for n in sorted(values):
            if result and result[-1][1] == n - 1:
                result[-1][1] = n
            else:
                result.append([n, n])
        return result

    return {"schema": 1, "source": "https://gtfs.sofiatraffic.bg/api/v1/static",
            "sourceSha256": hashlib.sha256(archive).hexdigest(),
            "geometrySha256": geometry, "generatedAt": generated.astimezone(timezone.utc).isoformat(),
            "start": start.isoformat(), "end": end.isoformat(), "routeCount": len(routes),
            "services": [ranges(services[s]) for s in service_ids],
            "trips": [[r, t, shape, service_number[service]]
                      for (r, t), (shape, service) in sorted(trips.items())]}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--gtfs", type=Path, required=True)
    parser.add_argument("--city", type=Path, default=Path("game/js/city-data.js"))
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--packed-js", action="store_true", help="Write a gzip-packed, data-only script for browser and Android file assets")
    args = parser.parse_args()
    with args.gtfs.open("rb") as file:
        archive = file.read(MAX_ARCHIVE + 1)
    source = args.city.read_text(encoding="utf-8")
    city = json.loads(source.split("const SofiaCityData = ", 1)[1].rstrip(";\n"))
    result = build(city, archive, datetime.now(timezone.utc))
    # Encode public strings as JSON, never executable code from the archive.
    encoded = compact(result)
    if args.packed_js:
        packed = base64.b64encode(gzip.compress(encoded.encode("utf-8"), mtime=0)).decode("ascii")
        output = "// Official CGM GTFS, CC BY 4.0; generated by tools/build-trip-direction-index.py.\n"
        output += "const SofiaPackedTripDirections = " + json.dumps(packed) + ";\n"
    else:
        output = encoded + "\n"
    args.out.write_text(output, encoding="utf-8")
    print("Indexed", len(result["trips"]), "exact directed trip/route identities;",
          len(result["services"]), "service calendars;", args.out.stat().st_size, "bytes")

if __name__ == "__main__":
    main()
