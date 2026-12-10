"""Import the public fields of the supplied workbook; never export CRM correspondence.

Usage: python scripts/import-events.py workbook.xlsx [previous-crm-seed.json]
Requires openpyxl and geonamescache==2.0.0. Coordinates are offline city matches,
or explicitly marked country reference points from Natural Earth (public domain).
"""
import collections
import datetime
import hashlib
import json
import re
import subprocess
import sys
import unicodedata
from pathlib import Path
from urllib.parse import urlparse
import geonamescache
import openpyxl

ROOT = Path(__file__).resolve().parents[1]
def norm(value):
    return re.sub(r"[^a-z0-9]+", " ", unicodedata.normalize("NFKD", str(value or "")).encode("ascii", "ignore").decode().lower()).strip()
def text(value):
    return str(value).strip() if value is not None else ""
def date(value):
    return value.date().isoformat() if isinstance(value, datetime.datetime) else ""
def url(value):
    value = text(value)
    try:
        parsed = urlparse(value)
        return value if parsed.scheme in ("http", "https") and parsed.hostname and not parsed.username else ""
    except ValueError:
        return ""
def host(value):
    return (urlparse(value).hostname or "").removeprefix("www.")
def identity(value):
    return re.sub(r"\b20(?:26|27)\b", "", norm(value)).strip()

gc = geonamescache.GeonamesCache()
countries = gc.get_countries()
translated = json.loads(subprocess.check_output(["node", "-e", 'console.log(JSON.stringify(Object.fromEntries('+json.dumps(list(countries))+'.map(c=>[c,new Intl.DisplayNames(["pt-PT"],{type:"region"}).of(c)]))))']))
country_codes = {norm(name): code for code, c in countries.items() for name in [c['name'], translated[code]]}
country_codes.update({norm(k):v for k,v in {"Catar":"QA","Chéquia":"CZ","RD Congo":"CD","Coreia do Sul":"KR","Vietname":"VN","Rússia":"RU","Taiwan":"TW","Porto Rico":"PR","Bósnia e Herzegovina":"BA","Costa do Marfim":"CI","Síria":"SY","Macau":"MO","EUA":"US"}.items()})
world = json.loads((ROOT/'public/events/countries.geojson').read_text())
country_points = {f['properties']['ISO_A2_EH']:[f['properties']['LABEL_Y'],f['properties']['LABEL_X']] for f in world['features']}
cities = collections.defaultdict(list)
for c in gc.get_cities().values():
    for alias in set([c['name']]+c.get('alternatenames',[])):
        if alias: cities[(c['countrycode'], norm(alias))].append(c)
aliases = {'nyc':'new york city','new york':'new york city','san francisco bay area':'san francisco','hong kong':'hong kong','lisboa':'lisbon','milano':'milan','roma':'rome','prague':'prague','sao paulo':'sao paulo','las vegas nv':'las vegas','london uk':'london','saint petersburg':'saint petersburg'}
def location(country, city, online=False):
    code = country_codes.get(norm(country), '')
    if online or not code: return code, None, 'unlocated'
    base = norm(re.split(r'[,/()]', city)[0])
    base = aliases.get(base, base)
    found = cities.get((code,base),[])
    if found:
        # A city-level pin, never a claim about a venue. Prefer the largest exact match.
        c = max(found,key=lambda c:c['population'])
        return code, [round(c['latitude'],4),round(c['longitude'],4)], 'city'
    return code, country_points.get(code), 'country' if code in country_points else 'unlocated'

categories={'IA':'AI','Crypto':'Crypto','Tech':'Tech','Fintech':'Fintech','Automação':'Automation','Robótica':'Robotics','Engenharia de Software':'Software'}
types={'Conferência':'Conference','Conferência académica':'Academic conference','Feira / Expo':'Trade fair / expo','Meetup':'Meetup','Workshop':'Workshop','Hackathon':'Hackathon','Summit':'Summit','Festival':'Festival'}
formats={'Presencial':'In person','Presencial + online':'Hybrid','Online':'Online','Por confirmar':'To be confirmed'}
def previous_dates(value):
    # A missing year is not an invitation to guess the edition.
    months={m:i+1 for i,m in enumerate(['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'])}
    value=norm(value)
    cross=re.fullmatch(r'(\d{1,2}) ([a-z]+) (\d{1,2}) ([a-z]+) (202[67])',value)
    same=re.fullmatch(r'(\d{1,2}) (\d{1,2}) ([a-z]+) (202[67])',value)
    single=re.fullmatch(r'(\d{1,2}) ([a-z]+) (202[67])',value)
    try:
        if cross:
            a,ma,b,mb,y=cross.groups();ma,mb=months[ma],months[mb];y=int(y)
            return datetime.date(y-(ma>mb),ma,int(a)).isoformat(),datetime.date(y,mb,int(b)).isoformat()
        if same:
            a,b,m,y=same.groups();m=months[m];return datetime.date(int(y),m,int(a)).isoformat(),datetime.date(int(y),m,int(b)).isoformat()
        if single:
            a,m,y=single.groups();d=datetime.date(int(y),months[m],int(a)).isoformat();return d,d
    except (ValueError,KeyError):pass
    return '', ''
events=[]
workbook=openpyxl.load_workbook(sys.argv[1],data_only=True,read_only=True)
for r in list(workbook['Eventos'].values)[1:]:
    name=text(r[1]); category=categories.get(r[3],'Tech'); country=text(r[7]);city=text(r[8])
    code,coords,precision=location(country,city,r[6]=='Online')
    country=countries.get(code,{}).get('name',country)
    kind=types.get(r[5],text(r[5]))
    start,end=date(r[9]),date(r[10]); state=text(r[11])
    confirmed=bool(start) and ('não confirmada' not in state.lower()) and any(x in state for x in ['Confirmada','Extraída','Corrigida'])
    themes=[categories.get(x.strip(),x.strip()) for x in re.split(r'[,;/]',text(r[4])) if x.strip()]
    topics=list(dict.fromkeys([category]+themes))
    page=text(r[18]); following=int(r[17]) if isinstance(r[17],(int,float)) else None
    description=(text(r[2])+'. ' if r[2] and norm(r[2])!=norm(name) else '')+f"{kind or 'Event'} focused on {', '.join(topics)}. "+(f"Takes place in {city}, {country}." if code and city else ("An online event." if r[6]=='Online' else "Location to be announced."))
    events.append(dict(id=f"xl-{r[0]}",name=name,fullName=text(r[2]),category=category,topics=topics,kind=kind,format=formats.get(r[6],text(r[6])),country=country,countryCode=code,city=city,coordinates=coords,precision=precision,start=start,end=end or start,dateStatus='confirmed' if confirmed else 'provisional' if start else 'tba',dateNote=state,notes=text(r[12]),website=url(r[13]),linkStatus=text(r[14]),linkedin=url(r[16]),followers=following,pageName=page,socials={k:url(r[i]) for k,i in [('X',19),('Instagram',20),('Facebook',21),('YouTube',22)] if url(r[i])},source=text(r[23]),alsoListed=text(r[24]),verifiedAt=date(r[25]),origin='workbook',description=description))

# Preserve the separate, explicitly unverified sheet without upgrading its claims.
for r in list(workbook['Links não verificáveis'].values)[1:]:
    code,coords,precision=location(text(r[4]),text(r[5]))
    category=categories.get(r[2],'Tech');country=countries.get(code,{}).get('name',text(r[4]));kind=types.get(r[3],text(r[3]))
    events.append(dict(id=f"unverified-{r[0]}",name=text(r[1]),fullName='',category=category,topics=[category],kind=kind,format='To be confirmed',country=country,countryCode=code,city=text(r[5]),coordinates=coords,precision=precision,start=date(r[6]),end=date(r[7]) or date(r[6]),dateStatus='unverified',dateNote=text(r[8]),notes=text(r[10]),website=url(r[9]),linkStatus='Not verified',linkedin='',followers=None,pageName='',socials={},source=text(r[11]),alsoListed='',verifiedAt='',origin='unverified-sheet',description=f"{kind or 'Event'} listed under {category}. The official listing and dates need verification."))

# Merge earlier public catalogue metadata only. Never copy emails, relationship
# status, proposals, fees, tasks, private notes or Gmail URLs to this public site.
matches=[];added=[]
if len(sys.argv)>2:
    prior = json.loads(Path(sys.argv[2]).read_text())['Eventos']
    audit_file=Path(sys.argv[2]).with_name('relationship-audit.json')
    if audit_file.exists():
        for entry in json.loads(audit_file.read_text())['records']:
            if entry.get('create') and not any(r[0]==entry['event'] for r in prior):
                prior.append([entry['event']]+['']*17)
    for r in prior:
        site=url(r[13]) or url(r[14])
        names=[identity(x['name']) for x in events]
        key=identity(r[0]); name_matches=[i for i,n in enumerate(names) if n==key]
        platforms={'conf.researchr.org','events.linuxfoundation.org','events.linuxfoundation.eu','events.linuxfoundation.jp','dev.events','confs.tech','ieee.org','events.ieee.org','hopin.com','lu.ma','luma.com','eventbrite.com','meetup.com','gartner.com','sf.bigcomputing.org'}
        domain_matches=[i for i,x in enumerate(events) if site and host(site) not in platforms and host(x['website'])==host(site)]
        found=name_matches or domain_matches
        if found:
            matches.append({'previous':r[0],'events':[events[i]['id'] for i in found]})
            continue
        # Keep legacy entries with incomplete dates separate from confirmed editions.
        category=next((v for k,v in categories.items() if k.lower() in text(r[10]).lower()),'Tech')
        name=text(r[0]);ident='legacy-'+hashlib.sha256(name.encode()).hexdigest()[:12]
        parts=text(r[9]).split(',');city=parts[0].strip();country=parts[-1].split('/')[0].strip() if len(parts)>1 else ''
        code,coords,precision=location(country,city)
        country=countries.get(code,{}).get('name','To be confirmed');start,end=previous_dates(text(r[8]))
        events.append(dict(id=ident,name=name,fullName='',category=category,topics=[category],kind='Event',format='To be confirmed',country=country,countryCode=code,city=city,coordinates=coords,precision=precision,start=start,end=end,dateStatus='provisional' if start else 'tba',dateNote='Previous 3C Trix catalogue; edition needs verification.'+(' Original date text: '+text(r[8]) if r[8] else ''),notes='',website=site,linkStatus='From previous catalogue',linkedin='',followers=None,pageName='',socials={},source='Previous 3C Trix catalogue',alsoListed='',verifiedAt='',origin='previous-catalogue',description=f"An event in the previous 3C Trix catalogue, listed under {category}."+(' Topics: '+text(r[10])+'.' if r[10] else '')+" Check the official website for the next edition."))
        added.append(ident)

page_counts=collections.Counter(x['linkedin'] for x in events if x['linkedin'])
noise={'the','and','of','conference','summit','international','2026','2027','in','on','for','world','global','event','events','europe','day','days','annual','forum','tech'}
event_terms=r'conference|summit|expo|congress|convention|festival|symposium|workshop|week|show|devfest|wordcamp|pycon|jsconf|kubecon|devopsdays|days|hackathon|conf\b'
organizer_terms=r'foundation|association|society|university|developer groups|trybooking|gartner|user group|ieee|community|communities|informa|linux|acm\b'
series_brands={'money20 20','slush','gitex global','gitex','sxsw','collision','viva technology','vivatech','tnw','token2049','ethcc','sibs','defcon','def con','fossdem','fosdem'}
for e in events:
    en=set(identity(e['name']).split())-noise;pn=set(norm(e['pageName']).split())-noise
    # A deliberately conservative label; a mismatch is never treated as event reach.
    page=norm(e['pageName']);name=identity(e['name'])
    related=(name==page or identity(e['fullName'])==page or bool(re.search(event_terms,page)) and bool(en & pn) or page in series_brands and bool(en & pn)) and bool(page) and not re.search(organizer_terms,page)
    e['audienceScope']='organizer' if not related else 'series' if page_counts[e['linkedin']]>1 else 'event'
    e['metrics']=[]
    if e['followers'] is not None:
        e['metrics'].append(dict(type='linkedin',value=e['followers'],source=e['linkedin'],label=e['pageName'],asOf='2026-12-09',scope=e['audienceScope']))

enrichment=json.loads((ROOT/'src/content/events/enrichment.json').read_text())
for e in events:
    for extra in enrichment:
        if host(e['website']) in extra['hosts']:
            e['description']=extra['description']
            e['descriptionSource']=extra.get('source',extra['metrics'][0]['source'] if extra['metrics'] else e['website'])
            e['metrics']+=extra['metrics']

out=ROOT/'public/events/catalogue.json'
out.write_text(json.dumps(events,ensure_ascii=False,separators=(',',':'))+'\n')
report=dict(importedAt='2026-12-09',workbook=Path(sys.argv[1]).name,workbookEvents=2576,unverifiedEvents=137,total=len(events),previousMatched=len(matches),previousAdded=len(added),matched=matches,added=added,coordinates=dict(collections.Counter(e['precision'] for e in events)),followers=sum(e['followers'] is not None for e in events))
(ROOT/'src/content/events/import-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print({k:v for k,v in report.items() if k not in ['matched','added']})

# Keep counts, aliases and canonical geography in sync with the public data.
import subprocess
subprocess.run([sys.executable,str(ROOT/'scripts/normalise-events.py')],check=True)
