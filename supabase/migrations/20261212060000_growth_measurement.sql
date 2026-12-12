-- Preserve the owner check, service-role-only grants and daily anonymous hashes.
-- No additional personal identifiers or tracking storage.
begin;
create or replace function public.trix_site_analytics_report(p_user uuid,p_days integer default 7) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare result jsonb; since_at timestamptz;
begin
 if not exists(select 1 from public.trix_event_admins where user_id=p_user) then raise exception 'Analytics is private' using errcode='42501';end if;
 if p_days not in (1,7,30,90) then raise exception 'Invalid range' using errcode='22023';end if;
 since_at=(date_trunc('day',now() at time zone 'UTC')-(p_days-1)*interval '1 day') at time zone 'UTC';
 with base as materialized(select *, (at at time zone 'UTC')::date as day from public.trix_site_analytics where at>=since_at),
 pv as (select * from base where action='page_view'),
 engaged_visitors as (select day,visitor_hash,max(at) as last_action from base where visitor_hash is not null and action in ('website','calendar','save','rating','share') group by day,visitor_hash),
 engaged as (select day,count(*) as active from engaged_visitors group by day),
 daily as (select day,count(*) as pageviews,count(distinct visitor_hash) as visitors from pv group by day),
 series as (select d::date as day,coalesce(v.pageviews,0) as pageviews,coalesce(v.visitors,0) as visitors,coalesce(e.active,0) as active from generate_series((since_at at time zone 'UTC')::date,(now() at time zone 'UTC')::date,interval '1 day') d left join daily v on v.day=d::date left join engaged e on e.day=d::date),
 pages as (select path as label,count(*) as count from pv group by path order by count desc limit 20),
 sources as (select referrer as label,count(*) as count from pv group by referrer order by count desc limit 15),
 campaigns as (select concat(p.details->>'source',' / ',p.details->>'campaign') as label,count(*) as count, count(distinct p.visitor_hash) filter(where e.last_action>=p.at) as active from pv p left join engaged_visitors e on e.visitor_hash=p.visitor_hash and e.day=p.day where p.details->>'campaign' in ('atlas-ai-europe','atlas-ai-usa','atlas-ai-sf','atlas-launch','atlas-share') and p.details->>'source' in ('linkedin','newsletter','partner','whatsapp','instagram','friends') group by p.details->>'source',p.details->>'campaign' order by count desc limit 20),
 countries as (select coalesce(nullif(country,''),'Unknown') as label,count(*) as count from pv group by country order by count desc limit 15),
 devices as (select device as label,count(*) as count from pv group by device order by count desc),
 actions as (select action as label,count(*) as count from base where action<>'page_view' group by action order by count desc),
 searches as (select details->>'query' as label,count(*) filter(where action='search') as count,count(*) filter(where action='search_empty') as empty from base where action in ('search','search_empty') and coalesce(details->>'query','')<>'' group by details->>'query' order by count desc,empty desc limit 20),
 views as (select details->>'value' as label,count(*) as count from base where action='view' group by details->>'value' order by count desc),
 filters as (select concat(details->>'key',': ',details->>'value') as label,count(*) as count from base where action='filter' group by details->>'key',details->>'value' order by count desc limit 15),
 event_usage as (select event_id as id,action from base where event_id<>'' union all select e.id,b.action from base b join public.trix_events e on b.path='/events/'||e.slug where b.action='page_view' and b.event_id=''),
 events as (select e.id,e.name,e.slug,count(*) filter(where b.action='page_view') as views,count(*) filter(where b.action='website') as clicks,count(*) filter(where b.action='calendar') as calendar,count(*) filter(where b.action='save') as saves,count(*) filter(where b.action='rating') as ratings from event_usage b join public.trix_events e on e.id=b.id group by e.id order by views desc,clicks desc limit 20)
 select jsonb_build_object('days',p_days,'since',since_at,'generatedAt',now(),
 'startedAt',(select min(at) from public.trix_site_analytics),
 'pageviews',(select count(*) from pv),'visitors',(select coalesce(sum(visitors),0) from daily),
 'active',(select coalesce(sum(active),0) from engaged),
 'campaigns',coalesce((select jsonb_agg(to_jsonb(s)) from campaigns s),'[]'),
 'daily',coalesce((select jsonb_agg(to_jsonb(s) order by day) from series s),'[]'),
 'pages',coalesce((select jsonb_agg(to_jsonb(s)) from pages s),'[]'),
 'sources',coalesce((select jsonb_agg(to_jsonb(s)) from sources s),'[]'),
 'countries',coalesce((select jsonb_agg(to_jsonb(s)) from countries s),'[]'),
 'devices',coalesce((select jsonb_agg(to_jsonb(s)) from devices s),'[]'),
 'actions',coalesce((select jsonb_agg(to_jsonb(s)) from actions s),'[]'),
 'searches',coalesce((select jsonb_agg(to_jsonb(s)) from searches s),'[]'),
 'views',coalesce((select jsonb_agg(to_jsonb(s)) from views s),'[]'),
 'filters',coalesce((select jsonb_agg(to_jsonb(s)) from filters s),'[]'),
 'events',coalesce((select jsonb_agg(to_jsonb(s)) from events s),'[]')) into result;
 return result;
end;$$;
commit;
