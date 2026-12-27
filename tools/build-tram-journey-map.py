#!/usr/bin/env python3
"""Build a QA-only operational-journey map when GTFS omits direction/date/sequence.

No GTFS-RT fields are manufactured. Bounded static schedule windows support
a unique candidate date, not proof of actual operating identity. A later
collector must also verify the exact ordered platform geometry and independent
observations; ambiguous and repeated stops must fail closed.
"""
import argparse
import collections
import datetime as dt
import hashlib
import importlib.util
import pathlib
import zipfile
from zoneinfo import ZoneInfo

_spec = importlib.util.spec_from_file_location("strict_map", pathlib.Path(__file__).with_name("build-tram-eta-map.py"))
strict = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(strict)
SOFIA = ZoneInfo("Europe/Sofia")
EARLY_MS = 30 * 60 * 1000
LATE_MS = 120 * 60 * 1000


def parse_time(value):
    parts = value.split(":")
    if len(parts) != 3 or any(not p.isascii() or not p.isdecimal() or len(p) > 2 for p in parts):
        raise ValueError("Invalid GTFS stop time")
    hours, minutes, seconds = map(int, parts)
    if hours >= 48 or minutes >= 60 or seconds >= 60:
        raise ValueError("Stop time exceeds bounded two-service-day window")
    return (hours * 3600 + minutes * 60 + seconds) * 1000


def midnight(day):
    local = dt.datetime.combine(day, dt.time(), SOFIA)
    tomorrow = dt.datetime.combine(day + dt.timedelta(days=1), dt.time(), SOFIA)
    # Avoid imposing an unverified DST interpretation on a provider schedule.
    if local.utcoffset() != tomorrow.utcoffset():
        raise ValueError("DST transition requires a separately verified service-day mapping")
    return int(local.timestamp() * 1000)


def build(source, date, platform):
    center = dt.datetime.strptime(date, "%Y%m%d").date()
    if center.strftime("%Y%m%d") != date or not 2000 <= center.year <= 2100:
        raise ValueError("Invalid capture date")
    if not strict.valid_id(platform) or not source.is_file() or source.stat().st_size > strict.MAX_ARCHIVE:
        raise ValueError("Expected bounded GTFS ZIP and exact static platform")
    dates = [center + dt.timedelta(days=offset) for offset in range(-2, 3)]
    origins = {d: midnight(d) for d in dates}
    capture_start, capture_end = origins[center], midnight(center + dt.timedelta(days=1))
    sha = hashlib.sha256()
    with source.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            sha.update(chunk)
    with zipfile.ZipFile(source) as archive:
        active = {d: set() for d in dates}
        weekdays = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")
        seen = set()
        for row in strict.rows(archive, "calendar.txt", optional=True):
            sid = row["service_id"]
            if not strict.valid_id(sid) or sid in seen:
                raise ValueError("Invalid or duplicate calendar")
            seen.add(sid)
            start = dt.datetime.strptime(row["start_date"], "%Y%m%d").date()
            end = dt.datetime.strptime(row["end_date"], "%Y%m%d").date()
            for day in dates:
                if start <= day <= end and row[weekdays[day.weekday()]] == "1":
                    active[day].add(sid)
        date_keys = {d.strftime("%Y%m%d"): d for d in dates}
        seen = set()
        for row in strict.rows(archive, "calendar_dates.txt", optional=True):
            day = date_keys.get(row["date"])
            if day is None:
                continue
            sid, action = row["service_id"], row["exception_type"]
            if not strict.valid_id(sid) or action not in ("1", "2") or (day, sid) in seen:
                raise ValueError("Invalid or duplicate calendar exception")
            seen.add((day, sid))
            if action == "1":
                active[day].add(sid)
            else:
                active[day].discard(sid)
        if any(not active[d] for d in dates):
            raise ValueError("Incomplete adjacent service-day coverage")
        route_ids = set()
        for row in strict.rows(archive, "routes.txt"):
            if row["route_type"] == "0":
                rid = row["route_id"]
                if not strict.valid_id(rid) or rid in route_ids:
                    raise ValueError("Invalid or duplicate route ID")
                route_ids.add(rid)
        trips = {}
        for row in strict.rows(archive, "trips.txt"):
            rid, tid, sid = row["route_id"], row["trip_id"], row["service_id"]
            if rid not in route_ids or not any(sid in s for s in active.values()):
                continue
            if not strict.valid_id(tid) or tid in trips or len(trips) >= 50000:
                raise ValueError("Invalid or duplicate active static trip")
            direction = row.get("direction_id", "")
            if direction not in ("", "0", "1"):
                raise ValueError("Invalid static direction")
            trips[tid] = {"routeId": rid, "tripId": tid, "directionId": int(direction) if direction else None,
                          "dates": [d for d in dates if sid in active[d]], "stops": []}
        # Frequency-based trip IDs can identify multiple physical instances.
        # Without a verified start_time this QA variant cannot distinguish them.
        frequency_trips = set()
        for row in strict.rows(archive, "frequencies.txt", optional=True):
            tid = row["trip_id"]
            if not strict.valid_id(tid):
                raise ValueError("Invalid frequency trip identity")
            if tid in trips:
                frequency_trips.add(tid)
        trips = {tid: t for tid, t in trips.items() if tid not in frequency_trips}
        counts = collections.Counter()
        for row in strict.rows(archive, "stop_times.txt"):
            if row["stop_id"] == platform and row["trip_id"] in trips:
                counts[row["trip_id"]] += 1
        repeated = sum(n != 1 for n in counts.values())
        trips = {tid: t for tid, t in trips.items() if counts[tid] == 1}
        if not trips:
            raise ValueError("No active unambiguous serving trips")
        wanted = {platform}
        total = 0
        for row in strict.rows(archive, "stop_times.txt"):
            t = trips.get(row["trip_id"])
            if t is None:
                continue
            stop, seq = row["stop_id"], row["stop_sequence"]
            if not strict.valid_id(stop) or not seq.isascii() or not seq.isdecimal() or len(seq) > 6:
                raise ValueError("Invalid static stop identity")
            sequence = int(seq)
            arrival, departure = parse_time(row["arrival_time"]), parse_time(row["departure_time"])
            if sequence > 100000 or departure < arrival or len(t["stops"]) >= 2000 or total >= 2_000_000:
                raise ValueError("Invalid or oversized stop order")
            total += 1
            wanted.add(stop)
            t["stops"].append({"platformId": stop, "stopSequence": sequence,
                               "arrivalOffsetMs": arrival, "departureOffsetMs": departure})
        stops = {}
        for row in strict.rows(archive, "stops.txt"):
            sid = row["stop_id"]
            if sid not in wanted:
                continue
            if sid in stops or not strict.valid_id(row["stop_name"]) or row.get("location_type", "") not in ("", "0"):
                raise ValueError("Expected one exact platform, not a station or entrance")
            lat, lon = float(row["stop_lat"]), float(row["stop_lon"])
            if not 42.4 <= lat <= 43 or not 22.9 <= lon <= 23.8:
                raise ValueError("Invalid Sofia platform coordinates")
            stops[sid] = {"name": row["stop_name"], "lat": lat, "lon": lon}
        if wanted - stops.keys():
            raise ValueError("Missing selected stop geometry")
        rows = []
        terminals = 0
        for t in trips.values():
            order = sorted(t.pop("stops"), key=lambda s: s["stopSequence"])
            if any(a["stopSequence"] >= b["stopSequence"] or a["departureOffsetMs"] > b["arrivalOffsetMs"]
                   for a, b in zip(order, order[1:])):
                raise ValueError("Ambiguous stop sequence or reversed timetable")
            hit = [i for i, stop in enumerate(order) if stop["platformId"] == platform]
            if len(hit) != 1:
                raise ValueError("Changed platform occurrence")
            i = hit[0]
            dates_for_trip = t.pop("dates")
            if i == 0 or i == len(order) - 1:
                terminals += 1
                continue
            # Keep all active adjacent-day windows, including windows not
            # serving the chosen capture moment; never assume today's date.
            windows = [{"serviceDate": d.strftime("%Y%m%d"),
                        "firstMs": origins[d] + order[0]["arrivalOffsetMs"],
                        "lastMs": origins[d] + order[-1]["departureOffsetMs"]} for d in dates_for_trip]
            for stop in order:
                stop.update(stops[stop["platformId"]])
            rows.append({**t, "windows": windows, "stops": order, "targetIndex": i})
        if not rows:
            raise ValueError("No interior target with ordered neighboring stops")
        return {"schemaVersion": 2, "staticSource": {"sha256": sha.hexdigest(), "kind": "supplied-gtfs-static"},
                "captureDate": date, "captureStartMs": capture_start, "captureEndMs": capture_end,
                "earlyToleranceMs": EARLY_MS, "lateToleranceMs": LATE_MS,
                "platform": {"id": platform, **stops[platform]},
                "omittedRepeatedTrips": repeated, "omittedTerminalTrips": terminals,
                "omittedFrequencyTrips": len(frequency_trips),
                "trips": sorted(rows, key=lambda row: row["tripId"])}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("gtfs_zip", type=pathlib.Path)
    parser.add_argument("capture_date", help="YYYYMMDD, local capture date")
    parser.add_argument("platform_id")
    parser.add_argument("output", type=pathlib.Path)
    args = parser.parse_args()
    mapping = build(args.gtfs_zip, args.capture_date, args.platform_id)
    strict.local_output(args.output, mapping)
    print(f"Mapped {len(mapping['trips'])} unique interior trips; source SHA-256 {mapping['staticSource']['sha256']}")
