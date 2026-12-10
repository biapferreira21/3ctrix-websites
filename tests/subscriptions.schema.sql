-- Run only against an isolated test database after applying the migration.
set role service_role;
insert into public.trix_event_subscriptions(id,email,event_id,event_name,status,created_at,expires_at,confirmation_hash,confirmation_expires_at,unsubscribe_hash,unsubscribe_token,email_event_hash,source)
values ('00000000-0000-4000-8000-000000000001','sample@example.com','__newsletter','Newsletter','active',now(),now()+interval '2 years',repeat('a',64),now()+interval '14 days',repeat('b',64),'test-only-token',repeat('c',64),'legacy-kv');
do $$ begin
  if (select count(*) from public.trix_event_subscriptions) <> 1 then raise exception 'service role cannot read subscriptions'; end if;
  begin
    insert into public.trix_event_subscriptions select '00000000-0000-4000-8000-000000000002'::uuid,email,event_id,event_name,status,created_at,confirmed_at,notified_at,expires_at,repeat('d',64),confirmation_expires_at,repeat('e',64),unsubscribe_token,repeat('f',64),consent_version,source,preferences from public.trix_event_subscriptions;
    raise exception 'duplicate email/event should be rejected';
  exception when unique_violation then null; end;
end $$;
reset role;
set role anon;
do $$ begin
  begin perform email from public.trix_event_subscriptions; raise exception 'anonymous read was allowed'; exception when insufficient_privilege then null; end;
  begin delete from public.trix_event_subscriptions; raise exception 'anonymous write was allowed'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set role authenticated;
do $$ begin
  begin perform email from public.trix_event_subscriptions; raise exception 'authenticated public read was allowed'; exception when insufficient_privilege then null; end;
  begin update public.trix_event_subscriptions set status='active'; raise exception 'authenticated public write was allowed'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  if not (select relrowsecurity from pg_class where oid='public.trix_event_subscriptions'::regclass) then raise exception 'RLS missing'; end if;
end $$;
set role service_role;
delete from public.trix_event_subscriptions;
reset role;
select 'PASS: RLS, browser-role isolation, server access and duplicate protection' as result;
