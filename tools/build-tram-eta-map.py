#!/usr/bin/env python3
"""Build a local dated, one-platform tram QA map from a supplied official GTFS ZIP.

Only selected active tram trips and their stop order are retained; no rider,
vehicle or operator identifiers. The source archive is not modified or fetched.
"""
import argparse
import csv
import datetime as dt
import hashlib
import io
import json
import os
import pathlib
import zipfile

MAX_ARCHIVE = 256 * 1024 * 1024
MAX_MEMBER = 256 * 1024 * 1024
MAX_ROWS = 5_000_000


def rows(archive, name, optional=False):
    matches = [item for item in archive.infolist() if item.filename == name]
    if not matches and optional:
        return
    if len(matches) != 1 or matches[0].file_size > MAX_MEMBER:
        raise ValueError(f"Missing, duplicate or oversized GTFS member: {name}")
    with archive.open(matches[0]) as raw:
        with io.TextIOWrapper(raw, encoding="utf-8-sig", newline="") as stream:
            reader = csv.DictReader(stream)
            if not reader.fieldnames or len(reader.fieldnames) != len(set(reader.fieldnames)):
                raise ValueError(f"Invalid columns: {name}")
            for index, row in enumerate(reader):
                if index >= MAX_ROWS:
                    raise ValueError(f"Too many rows: {name}")
                if None in row or any(value is None for value in row.values()):
                    raise ValueError(f"Malformed CSV row: {name}")
                yield row


def valid_id(value):
    return isinstance(value, str) and 0 < len(value) <= 160 and value.strip() == value and all(
        ord(char) >= 32 and ord(char) != 127 for char in value
    )


def build(source, service_date, platform_id):
    service = dt.datetime.strptime(service_date, "%Y%m%d").date()
    if service.strftime("%Y%m%d") != service_date or not 2000 <= service.year <= 2100:
        raise ValueError("Invalid service date")
    if not valid_id(platform_id) or not source.is_file() or source.stat().st_size > MAX_ARCHIVE:
        raise ValueError("Expected bounded GTFS ZIP and exact platform ID")
    sha = hashlib.sha256()
    with source.open("rb") as file:
        for chunk in iter(lambda: file.read(1024 * 1024), b""):
            sha.update(chunk)
    with zipfile.ZipFile(source) as archive:
        calendar = set()
        seen = set()
        weekday = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")[service.weekday()]
        for row in rows(archive, "calendar.txt", optional=True):
            sid = row["service_id"]
            if not valid_id(sid) or sid in seen:
                raise ValueError("Duplicate or invalid service calendar")
            seen.add(sid)
            start = dt.datetime.strptime(row["start_date"], "%Y%m%d").date()
            end = dt.datetime.strptime(row["end_date"], "%Y%m%d").date()
            if start <= service <= end and row[weekday] == "1":
                calendar.add(sid)
        exceptions = {}
        for row in rows(archive, "calendar_dates.txt", optional=True):
            if row["date"] != service_date:
                continue
            sid = row["service_id"]
            action = row["exception_type"]
            if not valid_id(sid) or action not in ("1", "2") or sid in exceptions:
                raise ValueError("Duplicate or invalid service date exception")
            exceptions[sid] = action
        for sid, action in exceptions.items():
            if action == "1":
                calendar.add(sid)
            else:
                calendar.discard(sid)
        if not calendar:
            raise ValueError("No explicitly active service on requested date")
        selected = [row for row in rows(archive, "stops.txt") if row["stop_id"] == platform_id]
        if len(selected) != 1:
            raise ValueError("Expected exactly one static platform ID")
        stop = selected[0]
        if stop.get("location_type", "") not in ("", "0") or not valid_id(stop["stop_name"]):
            raise ValueError("Select an exact stop/platform, not a station or entrance")
        lat, lon = float(stop["stop_lat"]), float(stop["stop_lon"])
        if not (42.4 <= lat <= 43 and 22.9 <= lon <= 23.8):
            raise ValueError("Platform outside expected Sofia coordinate bounds")
        route_ids = set()
        for row in rows(archive, "routes.txt"):
            if row["route_type"] == "0":
                if not valid_id(row["route_id"]) or row["route_id"] in route_ids:
                    raise ValueError("Duplicate or invalid tram route")
                route_ids.add(row["route_id"])
        trips = {}
        for row in rows(archive, "trips.txt"):
            if row["service_id"] not in calendar or row["route_id"] not in route_ids:
                continue
            direction = row.get("direction_id", "")
            # Missing direction cannot be inferred. Exclude, not invent.
            if direction not in ("0", "1"):
                continue
            tid = row["trip_id"]
            if not valid_id(tid) or tid in trips or len(trips) >= 50000:
                raise ValueError("Duplicate, oversized or invalid dated tram trips")
            trips[tid] = {"routeId": row["route_id"], "tripId": tid, "directionId": int(direction), "stops": []}
        serving = set()
        for row in rows(archive, "stop_times.txt"):
            if row["trip_id"] in trips and row["stop_id"] == platform_id:
                serving.add(row["trip_id"])
        if not serving:
            raise ValueError("No active dated tram trip serves platform with exact direction")
        trips = {tid: trips[tid] for tid in serving}
        total = 0
        for row in rows(archive, "stop_times.txt"):
            trip = trips.get(row["trip_id"])
            if trip is None:
                continue
            raw_seq, stop_id = row["stop_sequence"], row["stop_id"]
            if not raw_seq.isascii() or not raw_seq.isdecimal() or len(raw_seq) > 6 or not valid_id(stop_id):
                raise ValueError("Invalid static stop identity")
            sequence = int(raw_seq)
            total += 1
            if sequence > 100000 or len(trip["stops"]) >= 2000 or total > 2_000_000:
                raise ValueError("Stop-order mapping exceeds limits")
            trip["stops"].append({"stopSequence": sequence, "platformId": stop_id})
        for trip in trips.values():
            trip["stops"].sort(key=lambda s: s["stopSequence"])
            sequences = [s["stopSequence"] for s in trip["stops"]]
            if len(sequences) != len(set(sequences)):
                raise ValueError("Ambiguous duplicate stop sequence")
        return {"schemaVersion": 1, "staticSource": {"sha256": sha.hexdigest(), "kind": "supplied-gtfs-static"},
                "serviceDate": service_date,
                "platform": {"id": platform_id, "name": stop["stop_name"], "lat": lat, "lon": lon},
                "trips": sorted(trips.values(), key=lambda row: row["tripId"])}


def local_output(path, data):
    # Exclusive creation, owner-private on POSIX. Never overwrite observations.
    encoded = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    if len(encoded) > 16 * 1024 * 1024:
        raise ValueError("Local mapping exceeds 16 MiB")
    with os.fdopen(os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "wb") as file:
        file.write(encoded)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("gtfs_zip", type=pathlib.Path)
    parser.add_argument("service_date", help="YYYYMMDD, local published service date")
    parser.add_argument("platform_id", help="Exact GTFS platform/stop_id")
    parser.add_argument("output", type=pathlib.Path, help="New private local map file")
    args = parser.parse_args()
    mapping = build(args.gtfs_zip, args.service_date, args.platform_id)
    local_output(args.output, mapping)
    print(f"Mapped {len(mapping['trips'])} dated tram trips; source SHA-256 {mapping['staticSource']['sha256']}")
