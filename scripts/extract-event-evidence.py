"""Build review candidates from collected evidence. No database or file mutations.

Usage: python scripts/extract-event-evidence.py catalogue.json /tmp/evidence/sources
Dates, names and locations must match. Existing details are only supplemented;
conflicting values are surfaced for review, never silently replaced. Speaker
names and prices always require editorial review of their current-edition context.
"""
import datetime
import html
import importlib.util
import json
from pathlib import Path
import re
import sys
from urllib.parse import urlparse,urljoin

spec=importlib.util.spec_from_file_location('event_evidence_collector',Path(__file__).with_name('collect-event-evidence.py'))
collector=importlib.util.module_from_spec(spec);spec.loader.exec_module(collector)

def clean(value,limit=1200):
    return re.sub(r'\s+',' ',re.sub(r'<[^>]+>',' ',html.unescape(str(value or '')))).strip()[:limit]

def norm(value):return ' '.join(sorted(collector.tokens(value)))
def same_city(a,b):
    aliases={'new york city':'new york','nyc':'new york','sf':'san francisco','washington dc':'washington','greater london':'london','munchen':'munich','nurnberg':'nuremberg','goteborg':'gothenburg','geneve':'geneva','gent':'ghent','sevilla':'seville','bruessel':'brussels'}
    a,b=norm(a),norm(b)
    aliases={norm(k):norm(v) for k,v in aliases.items()}
    return bool(a and b and aliases.get(a,a)==aliases.get(b,b))

def http_url(value,base):
    if not isinstance(value,str):return ''
    url=urljoin(base,value);u=urlparse(url)
    return url if u.scheme in ('https','http') and u.hostname and not u.username and not u.password else ''

def country_matches(value,event):
    if isinstance(value,dict):value=value.get('name','')
    aliases={'USA':'US','UNITED STATES OF AMERICA':'US','UK':'GB','UNITED KINGDOM':'GB','DEUTSCHLAND':'DE','ESPAÑA':'ES'}
    value=str(value or '').strip().upper()
    return bool(value and (value in [event.get('countryCode','').upper(),event.get('country','').upper()] or aliases.get(value)==event.get('countryCode')))

def candidate(event,evidence,today):
    if evidence.get('status')!=200:return None
    matches=collector.matching_schemas(event,evidence.get('schemaEvents',[]))
    if len(matches)!=1:return None
    schema=matches[0];source=evidence.get('finalURL') or evidence['url']
    text=evidence.get('text','');old=event.get('details') or {};proposed={};conflicts={};review={}
    if event['start'][:4] not in text:return None
    status=str(schema.get('eventStatus','')).rsplit('/',1)[-1]
    if status and status not in ('EventScheduled','EventScheduledStatus'):
        return {'id':event['id'],'url':source,'asOf':today,'review':{'eventStatus':status},'details':{},'conflicts':{}}
    locations=schema.get('location',[]);locations=[locations] if isinstance(locations,dict) else locations
    places=[l for l in locations if isinstance(l,dict) and l.get('@type')!='VirtualLocation'] if isinstance(locations,list) else []
    if len(places)==1:
        place=places[0];address=place.get('address',{})
        if isinstance(address,dict) and country_matches(address.get('addressCountry',''),event):
            city=address.get('addressLocality','')
            if same_city(city,event['city']):
                name=clean(place.get('name',''),250)
                generic=clean(name).lower() in {'tba','tbc','to be announced','to be confirmed'} or 'to be announced' in name.lower() or norm(name)==norm(event['city']+' '+event['country'])
                if name and not generic and not same_city(name,event['city']):proposed['venueName']=name
                if clean(address.get('streetAddress','')):
                    # Preserve the source's actual locality; never append a guessed catalogue city.
                    proposed['venueAddress']=', '.join(v for v in [clean(address.get('streetAddress','')),clean(address.get('postalCode','')),clean(city),event['country']] if v)
            elif city:review['city']={'catalogue':event['city'],'source':city,'place':place}
    zero_duration=schema.get('startDate')==schema.get('endDate')
    if zero_duration and 'T' in str(schema.get('startDate','')):review['placeholderTimes']=True
    for key,sourcekey in [('startsAt','startDate'),('endsAt','endDate')]:
        if zero_duration:continue
        value=str(schema.get(sourcekey,''))
        if re.search(r'T(?!00:00)\d\d:\d\d',value) and re.search(r'(?:Z|[+-]\d\d:?\d\d)$',value):
            try:datetime.datetime.fromisoformat(value.replace('Z','+00:00'));proposed[key]=value
            except ValueError:pass
    offers=schema.get('offers',[]);offers=[offers] if isinstance(offers,dict) else offers
    offers=offers if isinstance(offers,list) else []
    valid=[]
    for offer in offers:
        if not isinstance(offer,dict):continue
        availability=str(offer.get('availability','')).rsplit('/',1)[-1]
        if availability in ('SoldOut','OutOfStock','Discontinued','PreOrder'):continue
        if str(offer.get('priceValidUntil','9999'))[:10]<today or str(offer.get('validFrom',''))[:10]>today:continue
        link=http_url(offer.get('url',''),source) if offer.get('url') else ''
        if link and 'ticketURL' not in proposed:proposed['ticketURL']=link
        label=clean(offer.get('name',''),200)
        if re.search(r'\b(student|press|startup|volunteer|application|group|team|sponsor|exhibitor|partner|scholarship)\b',label,re.I):continue
        try:amount=float(offer['price']);currency=offer['priceCurrency']
        except (ValueError,TypeError,KeyError):continue
        if amount<0 or not re.fullmatch('[A-Z]{3}',str(currency)):continue
        if not label or amount==0:review.setdefault('offersNeedingContext',[]).append(offer);continue
        vat=offer.get('priceSpecification',{});vat=vat if isinstance(vat,dict) else {}
        price={'amount':amount,'currency':currency,'label':label,'tax':'Includes VAT' if vat.get('valueAddedTaxIncluded') is True else 'Excludes VAT' if vat.get('valueAddedTaxIncluded') is False else 'Check taxes at checkout','asOf':today}
        if re.fullmatch(r'\d{4}-\d{2}-\d{2}',str(offer.get('priceValidUntil',''))):price['validUntil']=offer['priceValidUntil']
        valid.append(price)
    if valid:review['prices']=valid
    performers=schema.get('performer',[]);performers=[performers] if isinstance(performers,dict) else performers
    people=[clean(p.get('name',''),150) for p in performers if isinstance(p,dict) and p.get('@type')=='Person' and p.get('name')] if isinstance(performers,list) else []
    if people:review['speakers']=list(dict.fromkeys(people))
    description=clean(schema.get('description',''))
    if description and description!=event.get('description'):review['description']=description
    for key,value in proposed.items():
        if old.get(key) and old[key]!=value:conflicts[key]={'catalogue':old[key],'source':value}
    additions={k:v for k,v in proposed.items() if not old.get(k)}
    if not additions and not conflicts and not review:return None
    return {'id':event['id'],'url':source,'asOf':today,'details':additions,'conflicts':conflicts,'review':review,'editionConfirmed':bool(schema.get('endDate')),'schema':schema}

def main():
    snapshot=json.loads(Path(sys.argv[1]).read_text());events=snapshot if isinstance(snapshot,list) else snapshot['events']
    byid={e['id']:e for e in events};result=[]
    for file in sorted(Path(sys.argv[2]).glob('*.json')):
        evidence=json.loads(file.read_text())
        for ident in evidence.get('ids',[]):
            fact=candidate(byid[ident],evidence,collector.TODAY)
            if fact:result.append(fact)
    print(json.dumps(result,ensure_ascii=False,indent=2))

if __name__=='__main__':main()
