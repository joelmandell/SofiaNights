"""Generate the ODbL vehicle dimensions table from the pinned SQLite database."""
import json,re,sqlite3,sys
from pathlib import Path
src=Path(__file__).with_name('street-models.txt')
db=sqlite3.connect(sys.argv[1])
rows=[]
def key(s):return re.sub('[^a-z0-9]','',s.lower())
for line in src.read_text().splitlines():
 make,models=line.split('|')
 data=db.execute('''select m.name,g.name,g.year_start,e.length_mm,e.width_mm,e.height_mm,e.wheelbase_mm
 from makes a join models m on a.id=m.make_id join generations g on m.id=g.model_id
 join engines e on e.generation_id=g.id where lower(a.name)=lower(?)
 and e.length_mm between 2400 and 5700 and e.width_mm between 1300 and 2200
 and e.height_mm between 1050 and 2200 and e.wheelbase_mm between 1600 and 3600
 and g.year_start <= 2025 order by g.year_start desc,e.id''',(make,)).fetchall()
 for item in models.split(','):
  name,style=item.split(':')
  target=name.removeprefix('Mazda') if make=='Mazda' else name
  target={'911':'911 Carrera','Defender':'Defender 110','XLV':'Tivoli XLV','Feroza':'Feroza Hardtop'}.get(target,target)
  extra={'CX-60':(2022,4745,1890,1674,2870),'Eclipse Cross':(2021,4545,1805,1685,2670),
         'Kalos':(2003,3880,1670,1495,2480),'Evanda':(2002,4770,1816,1440,2700),'Q30':(2016,4425,1805,1495,2700)}
  if name in extra:
   rows.append([make,name,style,name+' ('+str(extra[name][0])+')',*extra[name]])
   continue
  found=next((x for x in data if key(target) in map(key,x[0].split(' / '))),None)
  if not found:
   raise ValueError((make,name))
  rows.append([make,name,style,*found[1:]])
print(len(rows))
Path(sys.argv[2]).write_text('''// Adapted dimensions from gor3a/vehicle-makes-models and autoevolution.com.
// https://github.com/gor3a/vehicle-makes-models/tree/ad1d97654d7ac50b393bfeafad3b8b21f5f15657
// Selected generations and added body classes. ODbL 1.0 https://opendatacommons.org/licenses/odbl/1-0/
const StreetCarDimensions = [
'''+',\n'.join('  '+json.dumps(x,ensure_ascii=False) for x in rows)+'\n];\n')
