#!/usr/bin/env python3
"""Sofia Urban Mobility Centre static GTFS route IDs, CC BY 4.0."""
import csv, io, json, pathlib, urllib.request, zipfile, re, datetime
ROOT=pathlib.Path(__file__).resolve().parents[1]
URL='https://gtfs.sofiatraffic.bg/api/v1/static'
req=urllib.request.Request(URL,headers={'User-Agent':'SofiaNights route index (github.com/joelmandell/SofiaNights)'})
with urllib.request.urlopen(req,timeout=60) as response:
    payload=response.read(60*1024*1024+1)
if len(payload)>60*1024*1024: raise ValueError('GTFS archive exceeds limit')
with zipfile.ZipFile(io.BytesIO(payload)) as z:
    name=next(n for n in z.namelist() if n.rsplit('/',1)[-1]=='routes.txt')
    if z.getinfo(name).file_size>8*1024*1024: raise ValueError('routes file too large')
    table=list(csv.DictReader(io.TextIOWrapper(z.open(name),encoding='utf-8-sig')))
routes={}
for row in table:
    rid=row.get('route_id','').strip()
    num=row.get('route_short_name','').strip()
    typ=int(row.get('route_type') or -1)
    if typ==0 or 900<=typ<1000: kind='tram'
    elif typ in (11,800) or rid.upper().startswith('TB'): kind='trolleybus'
    elif typ==3 or 700<=typ<800: kind='bus'
    else: continue
    if not rid or len(rid)>80 or not num or len(num)>20 or not re.fullmatch(r'[\w .-]+',num): continue
    routes[rid]={'kind':kind,'num':num}
counts={k:sum(r['kind']==k for r in routes.values()) for k in ('tram','bus','trolleybus')}
if counts['tram']<5 or counts['bus']<20: raise ValueError('incomplete route index '+str(counts))
stamp=datetime.datetime.now(datetime.timezone.utc).isoformat()
out=ROOT/'game/js/transit-routes-data.js'
out.write_text("'use strict';\n// Generated from "+URL+" on "+stamp+"; Sofia Urban Mobility Centre, CC BY 4.0.\nconst SOFIA_TRANSIT_ROUTES = "+json.dumps(routes,ensure_ascii=False,sort_keys=True,separators=(',',':'))+";\n",encoding='utf-8')
print('Static GTFS route index:',counts)
