begin;
create table public.trix_event_ratings (
 id uuid primary key default gen_random_uuid(),
 subject_key text not null check (length(subject_key) between 3 and 600),
 event_id text not null,
 rater_hash text not null check (rater_hash ~ '^[0-9a-f]{64}$'),
 attended_year smallint not null check (attended_year between 2000 and 2100),
 venue smallint check (venue between 0 and 10),
 speakers smallint check (speakers between 0 and 10),
 networking smallint check (networking between 0 and 10),
 exhibitors smallint check (exhibitors between 0 and 10),
 programme smallint check (programme between 0 and 10),
 organisation smallint check (organisation between 0 and 10),
 value smallint check (value between 0 and 10),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint trix_rating_minimum check (num_nonnulls(venue,speakers,networking,exhibitors,programme,organisation,value) >= 3),
 unique(subject_key,rater_hash)
);
alter table public.trix_event_ratings enable row level security;
revoke all on public.trix_event_ratings from public,anon,authenticated;
grant select,insert,update,delete on public.trix_event_ratings to service_role;
comment on table public.trix_event_ratings is 'Private self-reported experience. One anonymous browser review per local event series; no emails, raw IP addresses or public edit rights.';
create index trix_event_ratings_retention on public.trix_event_ratings(attended_year,updated_at);

-- Keep weights aligned with event-ratings.ts: 10/20/20/10/15/15/10.
-- Missing criteria are skipped, not scored as zero. Completeness and recency
-- determine confidence; the application applies the Bayesian index blend.
create view public.trix_event_rating_summary with (security_invoker=true) as
with opinions as (
 select *,
  ((case when venue is not null then 10 else 0 end) +
   (case when speakers is not null then 20 else 0 end) +
   (case when networking is not null then 20 else 0 end) +
   (case when exhibitors is not null then 10 else 0 end) +
   (case when programme is not null then 15 else 0 end) +
   (case when organisation is not null then 15 else 0 end) +
   (case when value is not null then 10 else 0 end))::numeric as coverage,
  (coalesce(venue,0)*10+coalesce(speakers,0)*20+coalesce(networking,0)*20+
   coalesce(exhibitors,0)*10+coalesce(programme,0)*15+coalesce(organisation,0)*15+
   coalesce(value,0)*10)::numeric as points,
  1.0 / (1 + 0.5 * (extract(year from current_date)::integer-attended_year)) as recency
 from public.trix_event_ratings
 where attended_year between extract(year from current_date)::integer-3 and extract(year from current_date)::integer
   and updated_at >= now()-interval '3 years'
)
select subject_key,count(*)::integer as review_count,
 round(sum(coverage/100*recency),4) as effective_count,
 round(sum(points*recency)/nullif(sum(coverage*recency),0),3) as mean,
 min(attended_year)::integer as first_year,max(attended_year)::integer as last_year,
 jsonb_build_object(
 'venue',jsonb_build_object('mean',round(avg(venue),2),'count',count(venue)),
 'speakers',jsonb_build_object('mean',round(avg(speakers),2),'count',count(speakers)),
 'networking',jsonb_build_object('mean',round(avg(networking),2),'count',count(networking)),
 'exhibitors',jsonb_build_object('mean',round(avg(exhibitors),2),'count',count(exhibitors)),
 'programme',jsonb_build_object('mean',round(avg(programme),2),'count',count(programme)),
 'organisation',jsonb_build_object('mean',round(avg(organisation),2),'count',count(organisation)),
 'value',jsonb_build_object('mean',round(avg(value),2),'count',count(value))) as dimensions
from opinions group by subject_key;
revoke all on public.trix_event_rating_summary from public,anon,authenticated;
grant select on public.trix_event_rating_summary to service_role;

create function public.trix_save_event_rating(p_subject text,p_event text,p_rater text,p_year integer,p_scores jsonb)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if p_year not between extract(year from current_date)::integer-3 and extract(year from current_date)::integer
    or jsonb_typeof(p_scores) is distinct from 'object'
    or exists(select 1 from jsonb_object_keys(p_scores) k where k not in ('venue','speakers','networking','exhibitors','programme','organisation','value'))
    or exists(select 1 from jsonb_each(p_scores) t where t.value <> 'null'::jsonb and (jsonb_typeof(t.value) <> 'number' or (t.value::text)::numeric <> trunc((t.value::text)::numeric)))
 then raise exception 'Invalid event rating' using errcode='22023'; end if;
 insert into public.trix_event_ratings(subject_key,event_id,rater_hash,attended_year,venue,speakers,networking,exhibitors,programme,organisation,value)
 values(p_subject,p_event,p_rater,p_year,(p_scores->>'venue')::smallint,(p_scores->>'speakers')::smallint,
 (p_scores->>'networking')::smallint,(p_scores->>'exhibitors')::smallint,(p_scores->>'programme')::smallint,
 (p_scores->>'organisation')::smallint,(p_scores->>'value')::smallint)
 on conflict(subject_key,rater_hash) do update set event_id=excluded.event_id,attended_year=excluded.attended_year,
 venue=excluded.venue,speakers=excluded.speakers,networking=excluded.networking,exhibitors=excluded.exhibitors,
 programme=excluded.programme,organisation=excluded.organisation,value=excluded.value,updated_at=now();
end;
$$;
revoke all on function public.trix_save_event_rating(text,text,text,integer,jsonb) from public,anon,authenticated;
grant execute on function public.trix_save_event_rating(text,text,text,integer,jsonb) to service_role;

create function public.trix_prune_event_ratings() returns integer
language plpgsql security invoker set search_path='' as $$
declare removed integer;
begin
 delete from public.trix_event_ratings where attended_year < extract(year from current_date)::integer-3 or updated_at < now()-interval '3 years';
 get diagnostics removed = row_count;
 return removed;
end;
$$;
revoke all on function public.trix_prune_event_ratings() from public,anon,authenticated;
grant execute on function public.trix_prune_event_ratings() to service_role;
commit;
