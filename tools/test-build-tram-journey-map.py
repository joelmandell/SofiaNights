#!/usr/bin/env python3
"""Synthetic operational-map validation; no network or data provider claim."""
import pathlib
import tempfile
import zipfile
import importlib.util
import datetime as dt

root = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("journey_map", root/"tools"/"build-tram-journey-map.py")
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)

def fixture(path, bad=None):
    dates = ["20261225","20261226","20261227","20261228","20261229"]
    if bad == "calendar": dates.pop(0)
    with zipfile.ZipFile(path, "w") as z:
        z.writestr("calendar_dates.txt","service_id,date,exception_type\n"+"".join(f"S,{d},1\n" for d in dates))
        z.writestr("routes.txt","route_id,route_type\nTM1,0\n")
        z.writestr("trips.txt","route_id,service_id,trip_id,direction_id\nTM1,S,GOOD,\nTM1,S,REPEAT,1\nTM1,S,END,0\nTM1,S,FREQ,0\n")
        z.writestr("frequencies.txt","trip_id,start_time,end_time,headway_secs,exact_times\nFREQ,06:00:00,10:00:00,600,0\n")
        z.writestr("stops.txt","stop_id,stop_name,stop_lat,stop_lon,location_type\nA,A,42.69,23.32,0\nP,Platform,42.70,23.33,0\nB,B,42.71,23.34,0\n")
        rows=[("GOOD","A",1,"25:00:00"),("GOOD","P",4,"25:10:00"),("GOOD","B",8,"25:20:00"),
              ("REPEAT","A",1,"10:00:00"),("REPEAT","P",2,"10:10:00"),("REPEAT","B",3,"10:20:00"),("REPEAT","P",4,"10:30:00"),
              ("END","P",1,"12:00:00"),("END","B",2,"12:10:00"),("FREQ","A",1,"06:00:00"),("FREQ","P",2,"06:10:00"),("FREQ","B",3,"06:20:00")]
        if bad == "order": rows[2]=("GOOD","B",8,"24:20:00")
        if bad == "time": rows[2]=("GOOD","B",8,"48:20:00")
        z.writestr("stop_times.txt","trip_id,stop_id,stop_sequence,arrival_time,departure_time\n"+"".join(
            f"{trip},{stop},{seq},{time},{time}\n" for trip,stop,seq,time in rows))

with tempfile.TemporaryDirectory() as tmp:
    p=pathlib.Path(tmp)
    archive=p/"source.zip";fixture(archive)
    out=m.build(archive,"20261227","P")
    assert out["schemaVersion"]==2 and len(out["trips"])==1
    assert out["omittedRepeatedTrips"]==1 and out["omittedTerminalTrips"]==1 and out["omittedFrequencyTrips"]==1
    t=out["trips"][0]
    assert t["directionId"] is None and t["targetIndex"]==1
    assert [s["stopSequence"] for s in t["stops"]]==[1,4,8]
    assert [s["name"] for s in t["stops"]]==["A","Platform","B"]
    assert t["windows"][1]["firstMs"]==m.midnight(dt.date(2026,12,26))+25*3600000
    assert len(t["windows"])==5
    output=p/"map.json";m.strict.local_output(output,out)
    assert output.stat().st_mode & 0o777==0o600
    for bad in ["calendar","time","order"]:
        fixture(archive,bad)
        try: m.build(archive,"20261227","P")
        except ValueError: pass
        else: raise AssertionError("Invalid source accepted: "+bad)
    try: m.midnight(dt.date(2026,10,25))
    except ValueError: pass
    else: raise AssertionError("Ambiguous DST transition accepted")
print("Operational journey map: exact stop order, unknown direction retained, adjacent service dates, exclusions and safe output passed")
