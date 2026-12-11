begin;
create table public.trix_site_analytics (
 id uuid primary key,
 at timestamptz not null default now(),
 action text not null check(action in ('page_view','search','search_empty','view','filter','sort','website','calendar','save','rating','share','newsletter','signup')),
 path text not null check(length(path)<=200 and path ~ '^/[a-zA-Z0-9/_-]*$'),
 event_id text not null default '' check(length(event_id)<=100),
 details jsonb not null default '{}' check(jsonb_typeof(details)='object' and octet_length(details::text)<=1000),
 visitor_hash text check(visitor_hash ~ '^[a-f0-9]{64}$'),
 country text not null default '' check(country='' or country ~ '^[A-Z]{2}$'),
 device text not null check(device in ('Mobile','Desktop','Tablet')),
 referrer text not null default 'Direct / unknown' check(length(referrer)<=100)
);
create index trix_site_analytics_at on public.trix_site_analytics(at);
alter table public.trix_site_analytics enable row level security;
revoke all on public.trix_site_analytics from public,anon,authenticated;
grant select,insert,delete on public.trix_site_analytics to service_role;
comment on table public.trix_site_analytics is 'Private, cookie-free site measurements; daily keyed visitor hashes, no raw IP, user agent, account identifier or full referrer URL. 90-day retention. Read only through the owner-checked report.';
create function public.trix_collect_site_analytics(p_rows jsonb) returns integer
language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows) not between 1 and 20 then raise exception 'Invalid batch' using errcode='22023';end if;
 insert into public.trix_site_analytics(id,at,action,path,event_id,details,visitor_hash,country,device,referrer)
 select id,now(),action,path,coalesce(event_id,''),coalesce(details,'{}'),visitor_hash,coalesce(country,''),device,coalesce(referrer,'Direct / unknown')
 from jsonb_to_recordset(p_rows) as r(id uuid,action text,path text,event_id text,details jsonb,visitor_hash text,country text,device text,referrer text)
 on conflict(id) do nothing;
 get diagnostics n=row_count;
 return n;
end;$$;
create function public.trix_prune_site_analytics() returns integer
language plpgsql security invoker set search_path='' as $$
declare n integer;
begin delete from public.trix_site_analytics where at<now()-interval '90 days';get diagnostics n=row_count;return n;end;$$;
create function public.trix_site_analytics_report(p_user uuid,p_days integer default 7) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare result jsonb; since_at timestamptz;
begin
 if not exists(select 1 from public.trix_event_admins where user_id=p_user) then raise exception 'Analytics is private' using errcode='42501';end if;
 if p_days not in (1,7,30,90) then raise exception 'Invalid range' using errcode='22023';end if;
 since_at=(date_trunc('day',now() at time zone 'UTC')-(p_days-1)*interval '1 day') at time zone 'UTC';
 with base as materialized(select *, (at at time zone 'UTC')::date as day from public.trix_site_analytics where at>=since_at),
 pv as (select * from base where action='page_view'),
 daily as (select day,count(*) as pageviews,count(distinct visitor_hash) as visitors from pv group by day),
 series as (select d::date as day,coalesce(v.pageviews,0) as pageviews,coalesce(v.visitors,0) as visitors from generate_series((since_at at time zone 'UTC')::date,(now() at time zone 'UTC')::date,interval '1 day') d left join daily v on v.day=d::date),
 pages as (select path as label,count(*) as count from pv group by path order by count desc limit 20),
 sources as (select referrer as label,count(*) as count from pv group by referrer order by count desc limit 15),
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
revoke all on function public.trix_collect_site_analytics(jsonb),public.trix_prune_site_analytics(),public.trix_site_analytics_report(uuid,integer) from public,anon,authenticated;
grant execute on function public.trix_collect_site_analytics(jsonb),public.trix_prune_site_analytics(),public.trix_site_analytics_report(uuid,integer) to service_role;
commit;
