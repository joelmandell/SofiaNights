"""Generate outer service patterns from the same Sofia GTFS zip as city-data.js."""
import csv, datetime as dt, hashlib, io, json, math, sys, zipfile
from collections import defaultdict
from pathlib import Path

feed = Path(sys.argv[1])
digest = hashlib.sha256(feed.read_bytes()).hexdigest()
with open('game/js/city-data.js') as src:
    header = ''.join(next(src) for _ in range(4))
    if digest not in header:
        raise ValueError('Regenerate city-data.js from the same GTFS first')
    routes = json.loads(src.read().split(' = ',1)[1].strip().rstrip(';'))['routes']

archive = zipfile.ZipFile(feed)
def rows(name):
    with archive.open(name+'.txt') as f:
        yield from csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig'))

def seconds(t):
    h,m,s = map(int,t.split(':'))
    return h*3600+m*60+s

def date(value):
    return dt.datetime.strptime(value,'%Y%m%d').date()

info = next(rows('feed_info'))
first = date(info['feed_start_date'])
first += dt.timedelta(days=(-first.weekday())%7)
last = date(info['feed_end_date'])
days = [set() for _ in range((last-first).days+2)]
services = {}
for r in rows('calendar_dates'):
    i = (date(r['date'])-first).days+1
    if 0<=i<len(days) and r['exception_type']=='1':
        days[i].add(services.setdefault(r['service_id'],len(services)))
names = {r['stop_id']:r['stop_name'] for r in rows('stops')}
stops = {r['stop_id']:((float(r['stop_lon'])-23.328)*111320*math.cos(math.radians(42.693)),
                       (42.693-float(r['stop_lat']))*111320) for r in rows('stops')}
trips = list(rows('trips'))
indices = {k:i for i,k in enumerate(sorted({(r['route_id'],r['shape_id']) for r in trips if r['shape_id']}))}
assert len(indices)==len(routes)
times = defaultdict(list)
for r in rows('stop_times'):
    times[r['trip_id']].append((int(r['stop_sequence']),r['stop_id'],seconds(r['arrival_time']),seconds(r['departure_time'])))

# Match ordered stops to cumulative shape distance, preserving repeated stops on loops.
positions = {}
def distances(idx,ids):
    key = idx,ids
    if key in positions:
        return positions[key]
    line = routes[idx]
    points = list(zip(line[2::2],line[3::2]))
    segments = []
    length = 0
    for (a,b),(x,y) in zip(points,points[1:]):
        size = math.hypot(x-a,y-b)
        if size:
            segments.append((a,b,x-a,y-b,size,length))
            length += size
    result = []
    previous = 0
    for n,stop in enumerate(ids):
        x,y = stops[stop]
        best = math.inf
        chosen = previous
        for a,b,dx,dy,size,start in segments:
            if start+size<previous:
                continue
            t = max(0,min(1,((x-a)*dx+(y-b)*dy)/(size*size)))
            d = start+t*size
            if d<previous:
                continue
            error = (a+t*dx-x)**2+(b+t*dy-y)**2
            score = error+.0001*(d-previous)**2
            if score<best:
                best,chosen = score,d
        previous = chosen
        result.append(round(chosen))
    positions[key] = result
    return result

patterns,lookup,records = [],{},[]
platforms, label_ids = [], {}
for r in trips:
    idx = indices.get((r['route_id'],r['shape_id']))
    if idx is None or routes[idx][0]=='1' or r['service_id'] not in services:
        continue
    seq = sorted(times[r['trip_id']])
    if len(seq)<2:
        continue
    start = seq[0][2]
    ds = distances(idx,tuple(t[1] for t in seq))
    pattern = (idx,*[v for (_,_,a,b),d in zip(seq,ds) for v in (a-start,b-start,d)])
    # The same distances and times need not mean the same named stops.
    sequence = tuple(label_ids.setdefault(names[stop], len(label_ids)) for _,stop,_,_ in seq)
    key = (pattern, sequence)
    if key not in lookup:
        lookup[key] = len(patterns)
        patterns.append(pattern)
        platforms.append(sequence)
    records.append([start,seq[-1][3],services[r['service_id']],lookup[key]])
print(len(records),len(patterns),len(positions))
with open('game/js/outer-transit-data.js','w') as f:
    print('// Sofia Urban Mobility Centre CC BY 4.0 https://gtfs.sofiatraffic.bg/api/v1/static',digest,file=f)
    data = dict(first=str(first),days=[sorted(day) for day in days],trips=sorted(records),patterns=patterns,platforms=platforms,labels=list(label_ids))
    print('const SofiaOuterTimetable = '+json.dumps(data,separators=(',',':'))+';',file=f)
