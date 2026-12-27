#!/usr/bin/env python3
"""Synthetic static-map validation; no network or private observations."""
import importlib.util
import pathlib
import tempfile
import zipfile

spec = importlib.util.spec_from_file_location("builder", pathlib.Path(__file__).with_name("build-tram-eta-map.py"))
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)

def make(path, duplicate=False):
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr("calendar.txt", "service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nS,0,0,0,0,0,0,1,20261201,20261231\nX,0,0,0,0,0,0,1,20261201,20261231\n")
        archive.writestr("calendar_dates.txt", "service_id,date,exception_type\nX,20261227,2\nY,20261227,1\n")
        archive.writestr("stops.txt", "stop_id,stop_name,stop_lat,stop_lon,location_type\nP,Platform,42.7,23.3,0\n")
        archive.writestr("routes.txt", "route_id,route_type\nTM1,0\nA1,3\n")
        archive.writestr("trips.txt", "route_id,service_id,trip_id,direction_id\nTM1,S,active,0\nTM1,X,removed,0\nTM1,Y,added,1\nTM1,S,unknown,\nA1,S,bus,0\n")
        archive.writestr("stop_times.txt", "trip_id,stop_id,stop_sequence\nactive,P,12\nactive,PREV,3\nactive,P,7\nremoved,P,3\nadded,PREV,2\nadded,P,6\nunknown,P,7\nbus,P,4\n" + ("active,OTHER,7\n" if duplicate else ""))

with tempfile.TemporaryDirectory() as tmp:
    path = pathlib.Path(tmp) / "static.zip"
    make(path)
    result = builder.build(path, "20261227", "P")
    assert result["serviceDate"] == "20261227"
    assert [r["tripId"] for r in result["trips"]] == ["active", "added"]
    assert [x["stopSequence"] for x in result["trips"][0]["stops"]] == [3, 7, 12]
    assert result["trips"][1]["directionId"] == 1
    assert len(result["staticSource"]["sha256"]) == 64
    output = pathlib.Path(tmp) / "map.json"
    builder.local_output(output, result)
    try:
        builder.local_output(output, result)
        raise AssertionError("Overwrote private mapping")
    except FileExistsError:
        pass
    assert (output.stat().st_mode & 0o777) == 0o600
    make(path, duplicate=True)
    try:
        builder.build(path, "20261227", "P")
        raise AssertionError("Accepted duplicate stop sequence")
    except ValueError as exc:
        assert "duplicate stop sequence" in str(exc)
    try:
        builder.build(path, "20261228", "P")
        raise AssertionError("Accepted inactive service date")
    except ValueError as exc:
        assert "No explicitly active service" in str(exc)
print("Dated platform, repeated stop order, direction, service overrides and private output passed")
