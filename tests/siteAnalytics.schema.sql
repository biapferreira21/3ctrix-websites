-- Run in a transaction against Atlas; all synthetic measurements are rolled back.
begin;
do $$
declare owner_id uuid; r jsonb; inserted integer; baseline bigint;
begin
 select user_id into owner_id from public.trix_event_admins limit 1;
 select (public.trix_site_analytics_report(owner_id,7)->>'pageviews')::bigint into baseline;
 select public.trix_collect_site_analytics('[{"id":"de909f54-7208-4616-bf5f-d087825cf376","action":"page_view","path":"/events","device":"Mobile","visitor_hash":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","country":"PT","referrer":"google.com"},{"id":"05cd18b3-2b55-4637-88c2-2229ec2fb32a","action":"search_empty","path":"/events","device":"Mobile","details":{"query":"unmatched","results":0}}]'::jsonb) into inserted;
 if inserted<>2 then raise exception 'insert failed';end if;
 select public.trix_collect_site_analytics('[{"id":"de909f54-7208-4616-bf5f-d087825cf376","action":"page_view","path":"/events","device":"Mobile"}]'::jsonb) into inserted;
 if inserted<>0 then raise exception 'deduplication failed';end if;
 select public.trix_site_analytics_report(owner_id,7) into r;
 if (r->>'pageviews')::bigint<>baseline+1 or jsonb_array_length(r->'daily')<>7 then raise exception 'aggregation failed';end if;
 begin
  perform public.trix_site_analytics_report('00000000-0000-4000-8000-000000000001',7);
  raise exception 'access guard failed';
 exception when insufficient_privilege then null;end;
 if has_table_privilege('anon','public.trix_site_analytics','select') or has_table_privilege('authenticated','public.trix_site_analytics','select') or has_function_privilege('anon','public.trix_collect_site_analytics(jsonb)','execute') or has_function_privilege('authenticated','public.trix_site_analytics_report(uuid,integer)','execute') then raise exception 'browser privileges detected';end if;
end;$$;
rollback;
