#!/usr/bin/env python3
"""Synthetic exact route/index direction and calendar regression."""
import importlib.util
import io
import math
from datetime import datetime, timezone
from pathlib import Path
import zipfile

spec = importlib.util.spec_from_file_location("trip-index", Path(__file__).with_name("build-trip-direction-index.py"))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

def xy(lat, lon):
    return [round((lon-23.328)*111320*math.cos(math.radians(42.693))),
            round((42.693-lat)*111320)]
a = xy(42.693, 23.328)
b = xy(42.693, 23.330)
city = {"routes":[["0","6",*a,*b], ["0","6",*b,*a], ["3","42",*a,*b]]}

def archive(extra_trip="", extra_calendar=""):
    data = io.BytesIO()
    with zipfile.ZipFile(data,"w") as z:
        z.writestr("feed_info.txt","feed_start_date,feed_end_date\n20261227,20261231\n")
        z.writestr("routes.txt","route_id,route_type,route_short_name\nTM6,0,6\nA42,3,42\n")
        z.writestr("shapes.txt","shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence\nfwd,42.693,23.328,1\nfwd,42.693,23.330,2\nrev,42.693,23.330,1\nrev,42.693,23.328,2\nmiss,42.694,23.328,1\nmiss,42.694,23.330,2\n")
        z.writestr("trips.txt","route_id,trip_id,shape_id,service_id\nTM6,one,fwd,s\nTM6,two,rev,s\nA42,one,fwd,s\nTM6,wrong,miss,s\nTM6,absent,fwd,inactive\n"+extra_trip)
        z.writestr("calendar_dates.txt","service_id,date,exception_type\ns,20261227,1\ns,20261229,1\ns,20261230,1\n"+extra_calendar)
    return data.getvalue()

generated=datetime(2026,12,27,tzinfo=timezone.utc)
result=module.build(city,archive(),generated)
assert result["schema"]==1 and result["routeCount"]==3
assert result["services"]==[[[0,0],[2,3]]],result
assert result["trips"]==[["A42","one",2,0],["TM6","one",0,0],["TM6","two",1,0]],result
assert len(result["sourceSha256"])==64 and len(result["geometrySha256"])==64
# A duplicate exact key is unsafe regardless of row ordering or shape match.
duplicate=module.build(city,archive("TM6,one,rev,s\n"),generated)
assert [r for r in duplicate["trips"] if r[:2]==["TM6","one"]]==[]
try:
    module.build(city,archive(extra_calendar="s,20261227,2\n"),generated)
    raise AssertionError("Conflicting calendar exception accepted")
except ValueError as ex:
    assert "Duplicate calendar" in str(ex)
assert module.build({"routes":list(reversed(city["routes"]))},archive(),generated)["geometrySha256"]!=result["geometrySha256"]
print("Exact directed trip identities, duplicate denial, calendar_dates-only validity, geometry binding passed")
