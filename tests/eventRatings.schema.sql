begin;
select public.trix_save_event_rating('test:pt:lisbon','xl-1',repeat('a',64),extract(year from current_date)::integer,'{"venue":0,"speakers":10,"networking":5}');
do $$ begin
 if not exists(select 1 from public.trix_event_rating_summary where review_count=1 and mean=6 and effective_count=0.5) then raise exception 'Partial/zero score aggregate failed'; end if;
end $$;
select public.trix_save_event_rating('test:pt:lisbon','xl-1',repeat('a',64),extract(year from current_date)::integer,'{"venue":8,"speakers":8,"networking":8,"exhibitors":8,"programme":8,"organisation":8,"value":8}');
select public.trix_save_event_rating('test:pt:lisbon','xl-1',repeat('b',64),extract(year from current_date)::integer-1,'{"venue":10,"speakers":10,"networking":10,"exhibitors":10,"programme":10,"organisation":10,"value":10}');
do $$ begin
 if not exists(select 1 from public.trix_event_rating_summary where review_count=2 and mean=8.8 and effective_count=1.6667 and dimensions->'venue'->>'mean'='9.00') then raise exception 'Weighted or duplicate aggregate failed'; end if;
 if has_table_privilege('anon','public.trix_event_ratings','SELECT') or has_table_privilege('authenticated','public.trix_event_ratings','INSERT') or has_table_privilege('anon','public.trix_event_rating_summary','SELECT') then raise exception 'Browser grants are open'; end if;
 if has_function_privilege('anon','public.trix_save_event_rating(text,text,text,integer,jsonb)','EXECUTE') then raise exception 'RPC is public'; end if;
 if exists(select 1 from pg_proc where proname in ('trix_save_event_rating','trix_prune_event_ratings') and prosecdef) then raise exception 'Elevated function'; end if;
 begin perform public.trix_save_event_rating('bad:pt:x','xl-1',repeat('c',64),extract(year from current_date)::integer,'{"venue":-1,"speakers":8,"networking":8}');raise exception 'Invalid score accepted';exception when check_violation then null;end;
 begin perform public.trix_save_event_rating('bad:pt:x','xl-1',repeat('c',64),extract(year from current_date)::integer,'{"venue":8,"speakers":8}');raise exception 'Insufficient criteria accepted';exception when check_violation then null;end;
 begin perform public.trix_save_event_rating('bad:pt:x','xl-1',repeat('c',64),extract(year from current_date)::integer+1,'{"venue":8,"speakers":8,"networking":8}');raise exception 'Future edition accepted';exception when invalid_parameter_value then null;end;
end $$;
rollback;
