#!/usr/bin/env python3
"""Opt-in public CGM stop/shape coverage audit. Prints aggregate counts only; no vehicle IDs or positions are stored or printed."""
import urllib.request,io,zipfile,csv,hashlib,collections,json
base='https://gtfs.sofiatraffic.bg/api/v1/'
def fetch(path,n):
    with urllib.request.urlopen(urllib.request.Request(base+path,headers={'User-Agent':'SofiaNights official static source verification'}),timeout=45) as r: data=r.read(n+1)
    if not data or len(data)>n: raise RuntimeError('invalid official source size')
    return data
def varint(data,p):
    n=s=0
    while p<len(data) and s<70:
        b=data[p];p+=1;n|=(b&127)<<s
        if b<128:return n,p
        s+=7
    raise ValueError('invalid protobuf')
def fields(data):
    out=collections.defaultdict(list);p=0
    while p<len(data):
        key,p=varint(data,p);field,wire=key>>3,key&7
        if wire==0:v,p=varint(data,p)
        elif wire==2:
            n,p=varint(data,p);v=data[p:p+n];p+=n
        elif wire in (1,5):n=8 if wire==1 else 4;v=data[p:p+n];p+=n
        else: raise ValueError('unknown protobuf wire')
        if p>len(data):raise ValueError('invalid length')
        out[field].append(v)
    return out
def one(f,n):return f[n][0] if len(f[n])==1 else None
def string(f,n):
    v=one(f,n);return v.decode('utf-8','strict') if isinstance(v,bytes) else ''
feed=fields(fetch('vehicle-positions',4*1024*1024));live=[]
for entity in feed[2]:
    v=one(fields(entity),4)
    if not v:continue
    vf=fields(v);trip=one(vf,1)
    if not trip or not one(vf,2):continue
    tf=fields(trip);rid=string(tf,5);tid=string(tf,1);stop=string(vf,7)
    if rid and tid and stop:live.append((rid,tid,stop))
static=fetch('static',60*1024*1024)
with zipfile.ZipFile(io.BytesIO(static)) as z:
    names={x.filename.rsplit('/',1)[-1]:x for x in z.infolist()}
    def rows(name):
        e=names[name+'.txt']
        if e.file_size>300*1024*1024:raise RuntimeError('oversized source')
        return csv.DictReader(io.TextIOWrapper(z.open(e),encoding='utf-8-sig'))
    stops={r['stop_id'] for r in rows('stops')}
    trips={r['trip_id']:r for r in rows('trips') if r['trip_id'] in {a[1] for a in live}}
    active={a[1] for a in live}
    tripstops=collections.defaultdict(list);distcount=0;stopcount=0
    reader=rows('stop_times');columns=reader.fieldnames
    for r in reader:
        if r['trip_id'] not in active:continue
        row=(r['stop_id'],r['stop_sequence'],r.get('shape_dist_traveled') or '')
        tripstops[r['trip_id']].append(row);stopcount+=1;distcount+=bool(row[2])
    shapes={r['shape_id'] for r in trips.values()};shapepts=shapedist=0
    reader=rows('shapes');scolumns=reader.fieldnames
    for r in reader:
        if r['shape_id'] not in shapes:continue
        shapepts+=1;shapedist+=bool(r.get('shape_dist_traveled'))
    exact=known=unique=multiple=with_dist=first=last=0
    for rid,tid,stop in live:
        known+=stop in stops
        trip=trips.get(tid)
        if not trip or trip['route_id']!=rid:continue
        exact+=1
        ordered=sorted(tripstops[tid],key=lambda x:int(x[1]))
        match=[i for i,row in enumerate(ordered) if row[0]==stop]
        if len(match)==1:
            unique+=1;idx=match[0];with_dist+=bool(ordered[idx][2]);first+=idx==0;last+=idx==len(ordered)-1
        elif len(match)>1:multiple+=1
    print(json.dumps({'feedReportStopRows':len(live),'distinctPublicStops':len({a[2] for a in live}),'staticStopIdMatches':known,'exactTripMatches':exact,'uniqueStopOnExactTrip':unique,'duplicateStopOnExactTrip':multiple,'uniqueStopWithShapeDistance':with_dist,'firstStop':first,'lastStop':last,'tripStopRows':stopcount,'tripStopRowsWithDistance':distcount,'shapePoints':shapepts,'shapePointsWithDistance':shapedist,'stopTimeColumns':columns,'shapeColumns':scolumns,'staticSha256':hashlib.sha256(static).hexdigest()},sort_keys=True))
