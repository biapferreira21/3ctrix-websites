"""Canonical public event data, reviewed duplicate aliases and matching metadata.
Run after import-events.py. Requires geonamescache; never imports private fields.
"""
import collections, datetime, hashlib, json, re, subprocess, unicodedata
from pathlib import Path
import geonamescache
ROOT=Path(__file__).resolve().parents[1]
def key(s):return re.sub(r'[^a-z0-9]+',' ',unicodedata.normalize('NFKD',str(s or '')).encode('ascii','ignore').decode().lower()).strip()
gc=geonamescache.GeonamesCache(min_city_population=1000); countries=gc.get_countries(); cities=gc.get_cities()
english=json.loads(subprocess.check_output(['node','-e','console.log(JSON.stringify(Object.fromEntries('+json.dumps(list(countries))+'.filter(c=>c!=="CS").map(c=>[c,new Intl.DisplayNames(["en-GB"],{type:"region"}).of(c)]))))']))
index=collections.defaultdict(list)
for city in cities.values():
 for name in set([city['name']]+city.get('alternatenames',[])):
  if name:index[(city['countrycode'],key(name))].append(city)
empty={'','por anunciar','por confirmar','a anunciar','tba','tbc','unknown','to be confirmed','to be announced','online','none','local a confirmar'}
city_aliases={'new york':'new york city','nyc':'new york city','sao francisco':'san francisco','hong kong sar':'hong kong'}
def note_en(note):
 if not note:return ''
 replacements={'O site bloqueia acesso automático (anti-bot); não foi possível abrir a partir do servidor de verificação':'The original verification server was blocked by the official website. Dates remain unverified.', 'Erro de ligação a partir do servidor de verificação (pode estar em baixo ou bloquear tráfego de centros de dados)':'The original verification server could not connect to the official website. Dates remain unverified.', 'A página abriu mas sem conteúdo legível':'The original verification page loaded without readable content.'}
 if note in replacements:return replacements[note]
 if note.startswith('data de fim segundo '):return 'End date listed by '+note[len('data de fim segundo '):].replace('Lista fornecida (PDF)','the supplied listing').replace('lista fornecida (PDF)','the supplied listing')+'.'
 if ' indicava ' in note:return note.replace(' indicava ',' listed ').replace('Lista fornecida (PDF)','The supplied listing')
 if note.startswith('Edição anterior'):return 'Previous edition referenced in the original listing; the next edition’s dates or location still need confirmation.'
 if re.search(r'\b(site|data|edição|próxima|fornecida|finanças|não|página|lista|no site|segundo)\b',note,re.I):
  dates=re.findall(r'20\d\d-\d\d-\d\d',note)
  return 'The original listing contains additional verification qualifications.'+(' Other dates mentioned: '+', '.join(dict.fromkeys(dates))+'.' if dates else '')
 return note

path=ROOT/'public/events/catalogue.json'; events=json.loads(path.read_text()); before=len(events)
private_path=ROOT/'src/content/events/social-audience.json'
private_audience=json.loads(private_path.read_text()) if private_path.exists() else {}
for e in events:
 if 'followers' not in e:
  private=private_audience.get(e['id'],{})
  e['followers']=private.get('followers')
  e['metrics']=[m for m in e['metrics'] if m['type']!='linkedin']+private.get('metrics',[])

for e in events:
 old=(e['name'],e['city'],e['country']); aliases=set(e.get('aliases',[]))
 if 'Rise of AI Converence' in e['name']:
  e['name']=e['name'].replace('Rise of AI Converence','Rise of AI Conference');e['fullName']=e['fullName'].replace('Rise of AI Converence','Rise of AI Conference');e['description']=e['description'].replace('Rise of AI Converence','Rise of AI Conference')
 cc=e['countryCode']; city=e['city']; base=key(re.split(r'[,/()]',city)[0]);base=city_aliases.get(base,base)
 if not cc:
  cc={'eua':'US','eua online':'US','portugal':'PT','nigeria':'NG','australia':'AU','brisbane':'AU','dubai':'AE','singapura':'SG'}.get(key(city),'')
  if key(city) in {'eua','portugal','nigeria','australia'}:e['city']='';base=''
 if cc=='CN' and base in {'hong kong','hong kong sar'}:cc='HK';base='hong kong'
 if cc=='CN' and base in {'macau','macao'}:cc='MO';base='macao'
 e['city']={'eua online':'United States / online','eua reino unido':'United States / United Kingdom','serie internacional':'International series','asia':'Asia','circuito techcrunch':'International TechCrunch series','australia nova zelandia':'Australia / New Zealand','varios paises':'Multiple countries'}.get(key(e['city']),e['city'])
 if cc=='CS':cc='ME' if base in {'podgorica','kotor','budva','tivat'} else 'RS'
 matches=index.get((cc,base),[])
 if matches:
  c=max(matches,key=lambda c:c['population']);e['city']=c['name'];e['coordinates']=[round(c['latitude'],4),round(c['longitude'],4)];e['precision']='city';e['cityId']=str(c['geonameid']);e['timeZone']=c.get('timezone','');e['timeZoneSource']='GeoNames city reference'
 elif base in empty:e['city']='';e['cityId']=''
 else:e['cityId']=cc+':'+base
 e['countryCode']=cc if cc in english else '';e['country']=english.get(cc,'Online' if e['format']=='Online' else 'To be announced')
 if key(e['city']) in empty:e['city']=''
 for oldvalue,newvalue in zip(old,(e['name'],e['city'],e['country'])):
  if oldvalue and oldvalue!=newvalue:aliases.add(oldvalue)
 e['aliases']=sorted(aliases)
 if e['dateNote']!='':
  e.setdefault('originalDateNote',e['dateNote']); state=e['dateNote']
  e['dateNote']={'confirmed':'Dates recorded as confirmed on the official website.','provisional':'Dates require confirmation; check the official event website.','unverified':'The official dates could not be verified.','tba':'The next edition’s dates have not been announced.'}[e['dateStatus']]
 if e['notes']:
  e.setdefault('originalNotes',e['notes']);e['notes']=note_en(e['notes'])
 for oldvalue,newvalue in zip(old[1:],(e['city'],e['country'])):
  if oldvalue and oldvalue!=newvalue:e['description']=e['description'].replace(oldvalue,newvalue)

# Reviewed rename: the official site identifies Signal Week as formerly PBW.
reviewed={'xl-1652':'xl-1656'}
byid={e['id']:e for e in events}; merges=[]
def merge(keep,drop,reason):
 keep['aliases']=sorted(set(keep.get('aliases',[])+drop.get('aliases',[])+[drop['name']]))
 keep['aliasIds']=sorted(set(keep.get('aliasIds',[])+drop.get('aliasIds',[])+[drop['id']]))
 keep['topics']=list(dict.fromkeys(keep['topics']+drop['topics']))
 keep['provenance']=keep.get('provenance',[{k:keep[k] for k in ['id','name','origin','source','website']}])+drop.get('provenance',[{k:drop[k] for k in ['id','name','origin','source','website']}])
 for m in drop['metrics']:
  if not any((m['type'],m['source'],m['value'])==(n['type'],n['source'],n['value']) for n in keep['metrics']):keep['metrics'].append(m)
 merges.append(dict(kept=keep['id'],merged=drop['id'],reason=reason))
removed=set()
for old,new in reviewed.items():
 if old in byid and new in byid:merge(byid[new],byid[old],'Reviewed rebrand: same city and dates; Signal Week formerly Paris Blockchain Week.');removed.add(old)
seen={};canonical=[]
for e in events:
 if e['id'] in removed:continue
 k=(key(e['name']),e['cityId'],e['start'],e['end'])
 if e['start'] and e['cityId'] and k in seen:merge(seen[k],e,'Same normalized name, city and exact date range.')
 else:canonical.append(e);seen[k]=e

facts={}
for filename in ['extracted-details.json','details.json']:
 facts_path=ROOT/'src/content/events'/filename
 if facts_path.exists():
  for ident,fact in json.loads(facts_path.read_text()).items():
   previous=facts.get(ident,{})
   facts[ident]={**previous,**fact,'details':{**previous.get('details',{}),**fact.get('details',{})},'sources':previous.get('sources',[])+fact.get('sources',[])}
if facts:
 for e in canonical:
  if e['id'] in facts:
   fact=facts[e['id']];e['details']=fact['details'];e['detailsSources']=fact['sources']
   for k in ['start','end','dateStatus','dateNote']:
    if k in fact:e[k]=fact[k]
   if fact.get('description'):e['description']=fact['description'];e['descriptionSource']=fact['sources'][0]['url']

for e in canonical:
 if e['start']:
  for field in ['agendaURL','speakersURL','ticketURL']:
   value=e.get('details',{}).get(field,'')
   years=re.findall(r'(?<![0-9])20[0-9]{2}(?![0-9])',value)
   if any(int(year)<int(e['start'][:4]) for year in years):e['details'].pop(field,None)
 for field in ['startsAt','endsAt']:
  value=e.get('details',{}).get(field)
  if not value:continue
  # Some official JSON-LD appends an abbreviation after its numeric UTC offset.
  value=re.sub(r'([+-]\d{2}:?\d{2})\s+[A-Z]{2,5}$',r'\1',value)
  try:
   parsed=datetime.datetime.fromisoformat(value.replace('Z','+00:00'))
   if 'T' not in value:raise ValueError('no published time')
   e['details'][field]=parsed.isoformat(timespec='seconds')
  except ValueError:e['details'].pop(field,None)

path.write_text(json.dumps(canonical,ensure_ascii=False,separators=(',',':'))+'\n')
origins=collections.Counter();states=collections.Counter();allids=[]
for e in canonical:
 for p in e.get('provenance',[e]):origins[p['origin']]+=1
 states['tba' if not e['start'] else e['dateStatus']]+=1;allids+=[e['id']]+e.get('aliasIds',[])
metadata=dict(snapshotAt='2026-12-09',updatedAt='2026-12-10',total=len(canonical),sourceRecords=sum(origins.values()),origins=dict(origins),dateStates=dict(states),measured=sum(e['followers'] is not None for e in canonical),sha256=hashlib.sha256(path.read_bytes()).hexdigest())
(ROOT/'src/content/events/catalogue-meta.json').write_text(json.dumps(metadata,indent=2)+'\n')
prior=ROOT/'src/content/events/deduplication.json'
old=json.loads(prior.read_text()) if prior.exists() else []
(prior).write_text(json.dumps(old+[m for m in merges if m not in old],indent=2)+'\n')
print(metadata);print('new merges',merges)

# Public labels, slugs and private-note separation are shared with the web build.
subprocess.run(['node',str(ROOT/'scripts/prepare-events-public.mjs')],cwd=ROOT,check=True)
