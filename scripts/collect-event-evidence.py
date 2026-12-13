"""Collect public official-source evidence for editorial review; never writes the DB.

Usage: python scripts/collect-event-evidence.py catalogue.json /tmp/evidence --limit 650
Sources are rate-limited per host and robots exclusions are respected. Cached page
evidence is reused only for the same UTC day. JSON-LD candidates require a matching
edition date and event identity; candidates are not approval to publish a fact.
"""
import argparse
import collections
import concurrent.futures
import datetime
import hashlib
import html
from html.parser import HTMLParser
import ipaddress
import json
from pathlib import Path
import re
import socket
import time
import unicodedata
from urllib.error import HTTPError
from urllib.parse import urlparse, urljoin
from urllib.request import build_opener, HTTPRedirectHandler, Request
from urllib.robotparser import RobotFileParser

AGENT = '3CTrixEventsBot/1.0 (+https://3ctrix.com/events)'
TODAY = datetime.datetime.now(datetime.timezone.utc).date().isoformat()

def public_url(url):
    u=urlparse(url)
    if u.scheme not in ('http','https') or not u.hostname or u.username or u.password:
        raise ValueError('Public HTTP(S) sources only')
    if any(not ipaddress.ip_address(a[4][0]).is_global for a in socket.getaddrinfo(u.hostname,u.port or (443 if u.scheme=='https' else 80))):
        raise ValueError('Non-public destination')
    return url

class PublicRedirect(HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        return super().redirect_request(req,fp,code,msg,headers,public_url(newurl))

class PageText(HTMLParser):
    def __init__(self):
        super().__init__();self.hidden=0;self.parts=[];self.links=[];self.href=None;self.anchor=[];self.title='';self.in_title=False;self.meta={}
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag in ('script','style','svg'):self.hidden+=1
        if tag=='title':self.in_title=True
        if tag=='a':self.href=a.get('href');self.anchor=[]
        if tag=='meta' and a.get('content'):self.meta[a.get('property') or a.get('name') or '']=a['content']
    def handle_endtag(self,tag):
        if tag in ('script','style','svg'):self.hidden=max(0,self.hidden-1)
        if tag=='title':self.in_title=False
        if tag=='a' and self.href:self.links.append({'text':' '.join(self.anchor),'href':self.href});self.href=None
    def handle_data(self,data):
        if not self.hidden:
            value=re.sub(r'\s+',' ',data).strip()
            if value:self.parts.append(value)
            if self.href and value:self.anchor.append(value)
            if self.in_title:self.title+=value

def schema_nodes(value):
    if isinstance(value,list):
        for item in value:yield from schema_nodes(item)
    elif isinstance(value,dict):
        yield value
        for key in ('@graph','mainEntity','subEvent','itemListElement','item'):
            if key in value:yield from schema_nodes(value[key])

def schema_events(content):
    result=[]
    for match in re.finditer(r'<script\b[^>]*type=[\'"]application/ld\+json[\'"][^>]*>(.*?)</script>',content,re.S|re.I):
        try:
            for node in schema_nodes(json.loads(html.unescape(match[1]))):
                types=node.get('@type',[]);types=[types] if isinstance(types,str) else types
                if isinstance(types,list) and any(str(t).rsplit('/',1)[-1].endswith('Event') for t in types):result.append(node)
        except (ValueError,TypeError):pass
    return result

def tokens(value):
    value=''.join(c for c in unicodedata.normalize('NFKD',str(value or '')).lower() if not unicodedata.combining(c))
    return {t for t in re.findall(r'[^\W_]+',value) if len(t)>2 and not re.fullmatch(r'20\d\d',t) and t not in {'the','conference','summit','event','international','annual','and','for'}}

def matching_schemas(event,schemas):
    matches=[]
    for source in schemas:
        if not event.get('start') or str(source.get('startDate',''))[:10]!=event['start']:continue
        end=str(source.get('endDate',''))[:10]
        if end and end!=(event.get('end') or event['start']):continue
        a=tokens(event['name']) | tokens(event.get('fullName',''));b=tokens(source.get('name',''))
        if not a or not b or len(a&b)/min(len(a),len(b))<0.5:continue
        matches.append(source)
    return matches

def selected_events(events,limit):
    upcoming=[e for e in events if e.get('website') and (not e.get('start') or (e.get('end') or e['start'])>=TODAY)]
    def rank(e):
        return (0 if e.get('editorial',{}).get('enabled') else 1,
                0 if 'AI' in e.get('topics',[]) and (e.get('region')=='Europe' or e.get('countryCode')=='US') else 1,
                e.get('start') or '9999',-e.get('reachIndex',{}).get('score',0))
    return sorted(upcoming,key=rank)[:limit]

def collect(events,out,workers=8):
    out.mkdir(parents=True,exist_ok=True)
    grouped=collections.defaultdict(dict)
    for event in events:
        grouped[urlparse(event['website']).netloc].setdefault(event['website'],[]).append(event)
    def host(urls):
        opener=build_opener(PublicRedirect());robots={};last=0;results=[]
        def read(url,limit):
            with opener.open(Request(public_url(url),headers={'User-Agent':AGENT}),timeout=12) as response:
                content=response.read(limit+1)
                if len(content)>limit:raise ValueError('Source exceeds the bounded size')
                return response.status,response.url,response.headers.get('Content-Type',''),content.decode('utf-8',errors='replace')
        for url,entries in urls.items():
            digest=hashlib.sha256(url.encode()).hexdigest()[:20];file=out/(digest+'.json')
            if file.exists():
                previous=json.loads(file.read_text())
                if previous.get('asOf')==TODAY:results.append(previous);continue
            data={'url':url,'asOf':TODAY,'ids':[e['id'] for e in entries]}
            try:
                u=urlparse(url);base=u.scheme+'://'+u.netloc
                if base not in robots:
                    rp=RobotFileParser();rp.set_url(base+'/robots.txt')
                    try:
                        status,_,_,body=read(base+'/robots.txt',250000)
                        if status!=200:raise ValueError('robots not available')
                        rp.parse(body.splitlines());robots[base]=rp
                    except HTTPError as ex:robots[base]=True if ex.code==404 else False
                    except Exception:robots[base]=False
                rp=robots[base];delay=rp.crawl_delay(AGENT) if not isinstance(rp,bool) else None
                allowed=rp if isinstance(rp,bool) else rp.can_fetch(AGENT,url)
                if not allowed or (delay or 0)>10:data['status']='robots_unavailable_or_excluded'
                else:
                    wait=max(0,max(delay or 0,0.5)-(time.monotonic()-last))
                    if wait:time.sleep(wait)
                    status,final,ctype,raw=read(url,5_000_000);last=time.monotonic()
                    data.update(status=status,finalURL=final,contentType=ctype)
                    if status==200 and 'html' in ctype:
                        parser=PageText();parser.feed(raw)
                        schemas=schema_events(raw)
                        data.update(title=parser.title,meta=parser.meta,text='\n'.join(parser.parts)[:250000],links=parser.links,schemaEvents=schemas,
                                    matches={e['id']:matching_schemas(e,schemas) for e in entries})
            except Exception as ex:data.update(status='unavailable',error=str(ex))
            file.write_text(json.dumps(data,ensure_ascii=False,indent=2));results.append(data)
        return results
    result=[]
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
        for batch in pool.map(host,grouped.values()):
            result.extend(batch)
            print(json.dumps({'checked':len(result),'states':dict(collections.Counter(str(r.get('status')) for r in result))}),flush=True)
    return result

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('catalogue',type=Path);parser.add_argument('output',type=Path)
    parser.add_argument('--limit',type=int,default=650);parser.add_argument('--workers',type=int,default=8)
    args=parser.parse_args()
    data=json.loads(args.catalogue.read_text());events=data if isinstance(data,list) else data['events']
    selected=selected_events(events,args.limit)
    args.output.mkdir(parents=True,exist_ok=True)
    (args.output/'selected.json').write_text(json.dumps([e['id'] for e in selected]))
    results=collect(selected,args.output/'sources',max(1,min(10,args.workers)))
    (args.output/'collection-report.json').write_text(json.dumps([{'url':r['url'],'ids':r['ids'],'status':r.get('status'),'matchedEditions':sum(bool(v) for v in r.get('matches',{}).values())} for r in results],indent=2))
    print('Complete',len(results),'sources',sum(sum(bool(v) for v in r.get('matches',{}).values()) for r in results),'matching dated schemas',flush=True)

if __name__=='__main__':main()
