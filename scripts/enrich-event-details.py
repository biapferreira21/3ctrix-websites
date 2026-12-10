"""Read public Event JSON-LD and official programme links. No invented facts.
Only matching dated editions are enriched. Robots exclusions and failures skip
the page; nothing is removed from the catalogue. Run before normalise-events.py.
"""
import collections, concurrent.futures, datetime, html, ipaddress, json, re, socket, threading, time
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse,urljoin
from urllib.request import Request,urlopen,build_opener,HTTPRedirectHandler
from urllib.error import HTTPError
from urllib.robotparser import RobotFileParser
ROOT=Path(__file__).resolve().parents[1]; TODAY='2026-12-10'; AGENT='3CTrixEventsBot/1.0 (+https://3ctrix.com/events)'
robots={}; locks={}; guard=threading.Lock()
def public(url):
 u=urlparse(url)
 if u.scheme not in ['http','https'] or not u.hostname or u.username:raise ValueError('not public HTTP')
 if any(not ipaddress.ip_address(a[4][0]).is_global for a in socket.getaddrinfo(u.hostname,u.port or (443 if u.scheme=='https' else 80))):raise ValueError('not a public host')
 return url
class Redirect(HTTPRedirectHandler):
 def redirect_request(self,req,fp,code,msg,headers,newurl):return super().redirect_request(req,fp,code,msg,headers,public(newurl))
opener=build_opener(Redirect())
def fetch(url,limit=4_000_000):
 with opener.open(Request(public(url),headers={'User-Agent':AGENT}),timeout=8) as r:
  return r.read(limit).decode('utf-8',errors='replace')
def allowed(url):
 u=urlparse(url);base=u.scheme+'://'+u.netloc
 with guard:lock=locks.setdefault(base,threading.Lock())
 with lock:
  if base not in robots:
   rp=RobotFileParser();rp.set_url(base+'/robots.txt')
   try:rp.parse(fetch(base+'/robots.txt',250000).splitlines());robots[base]=rp
   except HTTPError as e:robots[base]=True if e.code==404 else False
   except Exception:robots[base]=False
  rp=robots[base]
  if isinstance(rp,bool):return rp
  return rp.can_fetch(AGENT,url) and (rp.crawl_delay(AGENT) or 0)<=10
class Links(HTMLParser):
 def __init__(self):super().__init__();self.links=[];self.href=None;self.text=''
 def handle_starttag(self,tag,attrs):
  if tag=='a':self.href=dict(attrs).get('href');self.text=''
 def handle_data(self,data):
  if self.href:self.text+=data
 def handle_endtag(self,tag):
  if tag=='a' and self.href:self.links.append((self.text.strip(),self.href));self.href=None
def nodes(value):
 if isinstance(value,list):
  for v in value:yield from nodes(v)
 elif isinstance(value,dict):
  yield value
  for k in ['@graph','mainEntity','subEvent','itemListElement','item']:
   if k in value:yield from nodes(value[k])
def schema_events(content):
 result=[]
 for m in re.finditer(r'<script\b[^>]*type=[\'"]application/ld\+json[\'"][^>]*>(.*?)</script>',content,re.S|re.I):
  try:
   for n in nodes(json.loads(html.unescape(m[1]))):
    t=n.get('@type',[]);t=[t] if isinstance(t,str) else t
    if any(str(x).endswith('Event') for x in t):result.append(n)
  except (ValueError,TypeError):pass
 return result
def clean(value,maxlen=700):return re.sub(r'<[^>]+>','',html.unescape(str(value or ''))).strip()[:maxlen]
def details(e,content,url):
 d={};parser=Links();parser.feed(content)
 for text,href in parser.links:
  target=urljoin(url,href)
  if not target.startswith(('https://','http://')) or re.search(r'202[0-6]',text):continue
  if 'agendaURL' not in d and re.search(r'\b(agenda|programme|program|schedule)\b',text,re.I) and not re.search(r'apply|submit|partner|volunteer',text,re.I):d['agendaURL']=target
  if 'speakersURL' not in d and re.search(r'\bspeakers\b',text,re.I) and not re.search(r'apply|submit|past|previous',text,re.I):d['speakersURL']=target
  if 'ticketURL' not in d and re.search(r'\b(buy tickets?|get (your )?(ticket|pass)|register now|tickets|passes)\b',text,re.I):d['ticketURL']=target
 for event in schema_events(content):
  start=str(event.get('startDate',''));end=str(event.get('endDate',''))
  # Never copy old editions or a different event listed on a directory page.
  if not e['start'] or start[:10]!=e['start'] or end and end[:10]!=e['end']:continue
  place=event.get('location',{});place=place[0] if isinstance(place,list) and place else place
  if isinstance(place,dict):
   address=place.get('address',{});country=address.get('addressCountry','') if isinstance(address,dict) else ''
   if isinstance(country,dict):country=country.get('name','')
   if len(country)==2 and country.upper()!=e['countryCode']:continue
   name=clean(place.get('name',''))
   street=clean(address.get('streetAddress','')) if isinstance(address,dict) else clean(address)
   if name and name.lower()!=e['city'].lower():d['venueName']=name
   if street:d['venueAddress']=', '.join(filter(None,[street,clean(address.get('postalCode','')) if isinstance(address,dict) else '',e['city'],e['country']]))
  for field,value in [('startsAt',start),('endsAt',end)]:
   if re.search(r'T(?!00:00)\d\d:\d\d',value):d[field]=value
  offers=event.get('offers',[]);offers=[offers] if isinstance(offers,dict) else offers
  prices=[]
  for offer in offers if isinstance(offers,list) else []:
   if not isinstance(offer,dict) or str(offer.get('availability','')).rsplit('/',1)[-1] in ['SoldOut','OutOfStock','Discontinued'] or offer.get('priceValidUntil','9999')[:10]<TODAY or offer.get('validFrom','')[:10]>TODAY:continue
   label=clean(offer.get('name',''))
   if re.search(r'\bstudent|press|startup|volunteer|application|group|team\b',label,re.I):continue
   try:price=float(offer['price']);currency=offer['priceCurrency']
   except (ValueError,KeyError,TypeError):continue
   if price<0 or currency not in ['EUR','USD','GBP','CHF','CAD','AUD','SGD','JPY','BRL','INR']:continue
   vat=offer.get('priceSpecification',{});vat=vat if isinstance(vat,dict) else {}
   prices.append({'amount':price,'currency':currency,'label':label,'tax':'VAT included' if vat.get('valueAddedTaxIncluded') is True else 'Excludes VAT' if vat.get('valueAddedTaxIncluded') is False else 'Check taxes at checkout','asOf':TODAY,'validUntil':offer.get('priceValidUntil','')[:10]})
  if prices:d['priceFrom']=min([p for p in prices if p['currency']==prices[0]['currency']],key=lambda p:p['amount']);d['ticketTypes']=list(dict.fromkeys(p['label'] for p in prices if p['label']))
  performers=event.get('performer',[]);performers=[performers] if isinstance(performers,dict) else performers
  names=[clean(p.get('name',''),120) for p in performers if isinstance(p,dict)] if isinstance(performers,list) else []
  if names:d['speakers']=names[:20]
  break
 return d
def run(item):
 url,entries=item
 try:
  if not allowed(url):return [],'excluded'
  content=fetch(url);out=[]
  for e in entries:
   d=details(e,content,url)
   if d:out.append((e['id'],{'details':d,'sources':[{'url':url,'asOf':TODAY,'method':'Official page links / matching Event JSON-LD'}]}))
  return out,'read'
 except Exception:return [],'unavailable'
import sys
price_only='--prices-only' in sys.argv
schema_only='--schema-only' in sys.argv
output=ROOT/'src/content/events/extracted-details.json';existing=json.loads(output.read_text()) if output.exists() else {}
price_ids={k for k,v in existing.items() if v['details'].get('priceFrom')}
if price_only:
 for ident in price_ids:
  existing[ident]['details'].pop('priceFrom',None);existing[ident]['details'].pop('ticketTypes',None)
events=json.loads((ROOT/'public/events/catalogue.json').read_text());grouped=collections.defaultdict(list)
for e in events:
 if (not price_only or e['id'] in price_ids) and (not schema_only or any(existing.get(e['id'],{}).get('details',{}).get(k) for k in ['startsAt','venueName'])) and e['website'] and (not e['start'] or (e['end'] or e['start'])>=TODAY):grouped[e['website']].append(e)
counts=collections.Counter();done=0
with concurrent.futures.ThreadPoolExecutor(max_workers=10) as pool:
 for result,state in pool.map(run,grouped.items()):
  counts[state]+=1;done+=1
  for ident,fact in result:existing[ident]={'details':{**existing.get(ident,{}).get('details',{}),**fact['details']},'sources':fact['sources']}
  if done%100==0:print('checked',done,'/',len(grouped),'enriched',len(existing),dict(counts),flush=True);output.write_text(json.dumps(existing,ensure_ascii=False,indent=2)+'\n')
output.write_text(json.dumps(existing,ensure_ascii=False,indent=2)+'\n');print('finished',done,'enriched',len(existing),dict(counts),flush=True)
