begin;
create table public.trix_events (
 id text primary key check(length(id) between 1 and 100),
 slug text not null unique check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug)<=180),
 name text not null check(length(btrim(name)) between 1 and 300),
 description text not null default '' check(length(description)<=5000),
 city text not null default 'TBA' check(length(city)<=150),
 country text not null default 'TBA' check(length(country)<=150),
 start_date date,end_date date,
 topics text[] not null default array['Tech'] check(cardinality(topics) between 1 and 7),
 website text not null default '' check(length(website)<=2000),
 format text not null default 'To be confirmed',
 data jsonb not null default '{}' check(jsonb_typeof(data)='object'),
 status text not null default 'draft' check(status in ('draft','published','archived')),
 revision integer not null default 1,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 check(end_date is null or (start_date is not null and end_date>=start_date))
);
create index trix_events_public_order on public.trix_events(status,id);
create index trix_events_dates on public.trix_events(start_date) where status='published';
create index trix_events_topics on public.trix_events using gin(topics) where status='published';
create table public.trix_event_internal (
 event_id text primary key references public.trix_events(id) on delete cascade,
 audience jsonb not null default '{}', source_metadata jsonb not null default '{}'
);
create table public.trix_event_admins (
 user_id uuid primary key references auth.users(id) on delete cascade,
 created_at timestamptz not null default now()
);
create table public.trix_event_catalogue_state (
 id integer primary key check(id=1),revision bigint not null default 0,
 updated_at timestamptz not null default now(),snapshot_at date not null default current_date
);
insert into public.trix_event_catalogue_state(id) values(1);
create table public.trix_event_catalogue_imports (
 id integer primary key check(id=1),digest text not null check(length(digest)=64),
 expected integer not null,started_at timestamptz not null default now(),completed_at timestamptz,
 manifest jsonb not null default '{}'
);

create table public.trix_event_catalogue_sources(name text primary key,data jsonb not null);
alter table public.trix_event_catalogue_sources enable row level security;
revoke all on public.trix_event_catalogue_sources from public,anon,authenticated;
grant select,insert,update on public.trix_event_catalogue_sources to service_role;
alter table public.trix_events enable row level security;
alter table public.trix_event_internal enable row level security;
alter table public.trix_event_admins enable row level security;
alter table public.trix_event_catalogue_state enable row level security;
alter table public.trix_event_catalogue_imports enable row level security;
revoke all on public.trix_events,public.trix_event_internal,public.trix_event_admins,
 public.trix_event_catalogue_state,public.trix_event_catalogue_imports from public,anon,authenticated;
grant select,insert,update,delete on public.trix_events,public.trix_event_internal,
 public.trix_event_catalogue_state,public.trix_event_catalogue_imports to service_role;
grant select on public.trix_event_admins to service_role;

-- Only the owner's already-confirmed account receives catalogue management.
insert into public.trix_event_admins(user_id)
select id from auth.users where lower(email)='beatrizferreira2176@gmail.com' and email_confirmed_at is not null;

create function public.trix_event_revision() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='UPDATE' then
   if new.id<>old.id or new.slug<>old.slug then
     raise exception 'Event IDs and permanent links cannot change' using errcode='22023';end if;
   if (new.city<>old.city or new.country<>old.country) and new.data->'coordinates' is not distinct from old.data->'coordinates' then
     new.data=(new.data-'coordinates')||'{"precision":"unlocated"}'::jsonb;
   end if;
   if new.country<>old.country and new.data->>'countryCode' is not distinct from old.data->>'countryCode' then
     new.data=new.data-'countryCode'-'region';
   end if;
   new.revision=old.revision+1;new.updated_at=now();
 end if;
 update public.trix_event_catalogue_state set revision=revision+1,updated_at=now() where id=1;
 return new;
end;$$;
revoke all on function public.trix_event_revision() from public,anon,authenticated;
create trigger trix_event_revision before insert or update on public.trix_events
for each row execute function public.trix_event_revision();

create function public.trix_read_event_catalogue() returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
 'rows',coalesce((select jsonb_agg(to_jsonb(e) order by id) from public.trix_events e where status='published'),'[]'::jsonb),
 'revision',s.revision,'updatedAt',s.updated_at,'snapshotAt',s.snapshot_at,
 'ready',exists(select 1 from public.trix_event_catalogue_imports where completed_at is not null))
 from public.trix_event_catalogue_state s where id=1
$$;
revoke all on function public.trix_read_event_catalogue() from public,anon,authenticated;
grant execute on function public.trix_read_event_catalogue() to service_role;

create function public.trix_save_catalogue_event(p_user uuid,p_record jsonb,p_revision integer default 0)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare current_row public.trix_events; saved public.trix_events; candidate public.trix_events;
begin
 if not exists(select 1 from public.trix_event_admins where user_id=p_user) then
   raise exception 'Catalogue management is private' using errcode='42501';end if;
 candidate=jsonb_populate_record(null::public.trix_events,p_record);
 select * into current_row from public.trix_events where id=candidate.id for update;
 if found then
   if current_row.revision<>p_revision then
     raise exception 'The event was changed. Reload it before saving.' using errcode='40001';end if;
   update public.trix_events set name=candidate.name,description=candidate.description,city=candidate.city,
    country=candidate.country,start_date=candidate.start_date,end_date=candidate.end_date,topics=candidate.topics,
    website=candidate.website,format=candidate.format,data=candidate.data,status=candidate.status
    where id=current_row.id returning * into saved;
 else
   if p_revision<>0 then raise exception 'Event not found' using errcode='22023';end if;
   -- Serialize identical new-event attempts. Existing imported editions are retained.
   perform pg_advisory_xact_lock(hashtext(lower(candidate.name||'|'||candidate.city||'|'||candidate.country||'|'||coalesce(candidate.start_date::text,'')||'|'||coalesce(candidate.end_date::text,''))));
   if exists(select 1 from public.trix_events e where e.status<>'archived' and lower(e.name)=lower(candidate.name)
     and lower(e.city)=lower(candidate.city) and lower(e.country)=lower(candidate.country)
     and e.start_date is not distinct from candidate.start_date and e.end_date is not distinct from candidate.end_date) then
     raise exception 'This event already exists' using errcode='23505';end if;
   insert into public.trix_events(id,slug,name,description,city,country,start_date,end_date,topics,website,format,data,status)
   values(candidate.id,candidate.slug,candidate.name,candidate.description,candidate.city,candidate.country,
    candidate.start_date,candidate.end_date,candidate.topics,candidate.website,candidate.format,candidate.data,candidate.status)
   returning * into saved;
 end if;
 return to_jsonb(saved);
end;$$;
revoke all on function public.trix_save_catalogue_event(uuid,jsonb,integer) from public,anon,authenticated;
grant execute on function public.trix_save_catalogue_event(uuid,jsonb,integer) to service_role;
comment on table public.trix_events is 'Canonical live catalogue. Public reads expose only published, sanitised event fields. Management requires an explicitly allowlisted, confirmed owner.';
comment on table public.trix_event_internal is 'Private imported audience and verification sources. Never returned by public catalogue, event, sitemap or share responses.';
comment on table public.trix_event_admins is 'Explicit owner allowlist; never infer administration from user-editable metadata, name or signup order.';
commit;
