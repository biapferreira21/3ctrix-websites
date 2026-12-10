begin;
create table public.trix_member_profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 email text not null unique check(email=lower(btrim(email)) and length(email)<=254),
 first_name text not null check(length(btrim(first_name)) between 1 and 80),
 last_name text not null check(length(btrim(last_name)) between 1 and 80),
 phone text check(phone is null or length(phone)<=30),
 country text check(country is null or length(country)<=80),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
alter table public.trix_member_profiles enable row level security;
revoke all on public.trix_member_profiles from public,anon,authenticated;
grant select,insert,update,delete on public.trix_member_profiles to service_role;
comment on table public.trix_member_profiles is 'Private Atlas account profiles. Password hashes and sessions are managed only by Supabase Auth. Never expose profile/contact data in rating aggregates or shared plans.';

alter table public.trix_event_ratings add column user_id uuid references public.trix_member_profiles(id) on delete cascade;
alter table public.trix_event_ratings add column learning smallint check(learning between 0 and 10);
alter table public.trix_event_ratings alter column attended_year drop not null;
alter table public.trix_event_ratings drop constraint trix_rating_minimum;
alter table public.trix_event_ratings add constraint trix_rating_minimum check(num_nonnulls(venue,speakers,networking,exhibitors,programme,organisation,value,learning)>=3);
alter table public.trix_event_ratings add constraint trix_rating_member_unique unique(subject_key,user_id);
comment on column public.trix_event_ratings.attended_year is 'Legacy anonymous review field, no longer collected. Current account reviews use submission time for recency.';
comment on column public.trix_event_ratings.user_id is 'Owner verified through Supabase Auth; NULL only on preserved legacy anonymous records, which are excluded from member summaries.';

create view public.trix_member_rating_summary with(security_invoker=true) as
with opinions as (
 select *,
 ((case when venue is not null then 10 else 0 end)+(case when speakers is not null then 15 else 0 end)+
 (case when networking is not null then 20 else 0 end)+(case when exhibitors is not null then 10 else 0 end)+
 (case when programme is not null then 15 else 0 end)+(case when organisation is not null then 10 else 0 end)+
 (case when value is not null then 10 else 0 end)+(case when learning is not null then 10 else 0 end))::numeric as coverage,
 (coalesce(venue,0)*10+coalesce(speakers,0)*15+coalesce(networking,0)*20+coalesce(exhibitors,0)*10+
 coalesce(programme,0)*15+coalesce(organisation,0)*10+coalesce(value,0)*10+coalesce(learning,0)*10)::numeric as points,
 1.0/(1+0.5*greatest(0,extract(epoch from(now()-updated_at))/(365.25*86400))) as recency
 from public.trix_event_ratings where user_id is not null and updated_at>=now()-interval '3 years'
)
select subject_key,count(*)::integer as review_count,round(sum(coverage/100*recency),4) as effective_count,
 round(sum(points*recency)/nullif(sum(coverage*recency),0),3) as mean,
 jsonb_build_object(
 'venue',jsonb_build_object('mean',round(avg(venue),2),'count',count(venue)),
 'speakers',jsonb_build_object('mean',round(avg(speakers),2),'count',count(speakers)),
 'networking',jsonb_build_object('mean',round(avg(networking),2),'count',count(networking)),
 'exhibitors',jsonb_build_object('mean',round(avg(exhibitors),2),'count',count(exhibitors)),
 'programme',jsonb_build_object('mean',round(avg(programme),2),'count',count(programme)),
 'organisation',jsonb_build_object('mean',round(avg(organisation),2),'count',count(organisation)),
 'value',jsonb_build_object('mean',round(avg(value),2),'count',count(value)),
 'learning',jsonb_build_object('mean',round(avg(learning),2),'count',count(learning))) as dimensions
 from opinions group by subject_key;
revoke all on public.trix_member_rating_summary from public,anon,authenticated;
grant select on public.trix_member_rating_summary to service_role;

create function public.trix_save_member_rating(p_subject text,p_event text,p_user uuid,p_rater text,p_scores jsonb)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if p_user is null or not exists(select 1 from public.trix_member_profiles where id=p_user)
 or jsonb_typeof(p_scores) is distinct from 'object'
 or exists(select 1 from jsonb_object_keys(p_scores) k where k not in ('venue','speakers','networking','exhibitors','programme','organisation','value','learning'))
 or exists(select 1 from jsonb_each(p_scores) t where t.value<>'null'::jsonb and (jsonb_typeof(t.value)<>'number' or (t.value::text)::numeric<>trunc((t.value::text)::numeric)))
 then raise exception 'Invalid member rating' using errcode='22023';end if;
 insert into public.trix_event_ratings(subject_key,event_id,user_id,rater_hash,venue,speakers,networking,exhibitors,programme,organisation,value,learning)
 values(p_subject,p_event,p_user,p_rater,(p_scores->>'venue')::smallint,(p_scores->>'speakers')::smallint,(p_scores->>'networking')::smallint,
 (p_scores->>'exhibitors')::smallint,(p_scores->>'programme')::smallint,(p_scores->>'organisation')::smallint,(p_scores->>'value')::smallint,(p_scores->>'learning')::smallint)
 on conflict(subject_key,user_id) do update set event_id=excluded.event_id,venue=excluded.venue,speakers=excluded.speakers,
 networking=excluded.networking,exhibitors=excluded.exhibitors,programme=excluded.programme,organisation=excluded.organisation,
 value=excluded.value,learning=excluded.learning,updated_at=now();
end;$$;
revoke all on function public.trix_save_member_rating(text,text,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.trix_save_member_rating(text,text,uuid,text,jsonb) to service_role;
create function public.trix_prune_member_ratings() returns integer language plpgsql security invoker set search_path='' as $$
declare removed integer;begin delete from public.trix_event_ratings where updated_at<now()-interval '3 years';get diagnostics removed=row_count;return removed;end;$$;
revoke all on function public.trix_prune_member_ratings() from public,anon,authenticated;
grant execute on function public.trix_prune_member_ratings() to service_role;

create table public.trix_event_plans (
 id uuid primary key default gen_random_uuid(),user_id uuid not null unique references public.trix_member_profiles(id) on delete cascade,
 title text not null default 'My event plan' check(length(title)<=100),
 event_ids text[] not null default '{}' check(cardinality(event_ids)<=100),
 share_token uuid unique,shared_event_ids text[] not null default '{}',shared_at timestamptz,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
alter table public.trix_event_plans enable row level security;
revoke all on public.trix_event_plans from public,anon,authenticated;
grant select,insert,update,delete on public.trix_event_plans to service_role;
comment on table public.trix_event_plans is 'Private saved events plus an explicitly published, revocable snapshot. Public share responses must omit owner IDs, email and personal profile data.';
create function public.trix_edit_event_plan(p_user uuid,p_action text,p_event text default null)
returns setof public.trix_event_plans language plpgsql security invoker set search_path='' as $$
begin
 if p_user is null or p_action not in ('add','remove','publish','revoke') then raise exception 'Invalid plan action' using errcode='22023';end if;
 insert into public.trix_event_plans(user_id) values(p_user) on conflict(user_id) do nothing;
 perform 1 from public.trix_event_plans where user_id=p_user for update;
 if p_action='add' then
  if p_event is null or length(p_event)>100 then raise exception 'Invalid event' using errcode='22023';end if;
  update public.trix_event_plans set event_ids=case when p_event=any(event_ids) then event_ids else array_append(event_ids,p_event) end,updated_at=now() where user_id=p_user;
 elsif p_action='remove' then update public.trix_event_plans set event_ids=array_remove(event_ids,p_event),updated_at=now() where user_id=p_user;
 elsif p_action='publish' then update public.trix_event_plans set share_token=coalesce(share_token,gen_random_uuid()),shared_event_ids=event_ids,shared_at=now(),updated_at=now() where user_id=p_user;
 else update public.trix_event_plans set share_token=null,shared_event_ids='{}',shared_at=null,updated_at=now() where user_id=p_user;
 end if;
 return query select * from public.trix_event_plans where user_id=p_user;
end;$$;
revoke all on function public.trix_edit_event_plan(uuid,text,text) from public,anon,authenticated;
grant execute on function public.trix_edit_event_plan(uuid,text,text) to service_role;
commit;
