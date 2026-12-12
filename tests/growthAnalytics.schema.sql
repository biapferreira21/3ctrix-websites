-- Synthetic measurements are transaction-scoped and rolled back.
begin;
do $$
declare owner_id uuid; before_report jsonb; after_report jsonb; campaign_before bigint; campaign_after bigint; active_before bigint; active_after bigint;
begin
 select user_id into owner_id from public.trix_event_admins limit 1;
 if owner_id is null then raise exception 'Missing studio owner'; end if;
 select public.trix_site_analytics_report(owner_id,7) into before_report;
 select coalesce((select (x->>'count')::bigint from jsonb_array_elements(before_report->'campaigns') x where x->>'label'='linkedin / atlas-ai-usa'),0) into campaign_before;
 select coalesce((select (x->>'active')::bigint from jsonb_array_elements(before_report->'campaigns') x where x->>'label'='linkedin / atlas-ai-usa'),0) into active_before;
 insert into public.trix_site_analytics(id,at,action,path,device,visitor_hash,details) values
 ('e0ee5961-878a-4db4-b54a-ff965a1bba01',now(),'page_view','/events/ai-usa','Mobile',repeat('b',64),'{"source":"linkedin","medium":"social","campaign":"atlas-ai-usa"}'),
 ('e0ee5961-878a-4db4-b54a-ff965a1bba02',now(),'website','/events/example','Mobile',repeat('b',64),'{}'),
 ('e0ee5961-878a-4db4-b54a-ff965a1bba03',now(),'calendar','/events/example','Mobile',repeat('b',64),'{}'),
 ('e0ee5961-878a-4db4-b54a-ff965a1bba04',date_trunc('day',now() at time zone 'UTC') at time zone 'UTC','website','/events/example','Mobile',repeat('c',64),'{}'),
 ('e0ee5961-878a-4db4-b54a-ff965a1bba05',now(),'page_view','/events/ai-usa','Mobile',repeat('c',64),'{"source":"linkedin","medium":"social","campaign":"atlas-ai-usa"}');
 select public.trix_site_analytics_report(owner_id,7) into after_report;
 if (after_report->>'active')::bigint<>(before_report->>'active')::bigint+2 then raise exception 'Active visitor deduplication failed'; end if;
 select (x->>'count')::bigint,(x->>'active')::bigint into campaign_after,active_after from jsonb_array_elements(after_report->'campaigns') x where x->>'label'='linkedin / atlas-ai-usa';
 if campaign_after<>campaign_before+2 or active_after<>active_before+1 then raise exception 'Campaign attribution or action ordering failed'; end if;
 begin
  perform public.trix_site_analytics_report('00000000-0000-4000-8000-000000000001',7);
  raise exception 'Access guard failed';
 exception when insufficient_privilege then null;end;
 if has_table_privilege('anon','public.trix_site_analytics','select') or has_function_privilege('authenticated','public.trix_site_analytics_report(uuid,integer)','execute') then raise exception 'Private report exposed';end if;
end;$$;
rollback;
