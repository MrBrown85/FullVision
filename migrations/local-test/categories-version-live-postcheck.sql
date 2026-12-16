-- Read-only post-check, after the apply for migrations/2026121607_categories_version.sql (2026-12-16).
-- SELECTs only. Every row says ok. Run it with public on the search path, as Supabase's SQL tools do.
with want(fn, after_md5, old_sig, may) as (values
    -- FINGERPRINTS-BEGIN postcheck
    ('public.save_categories(uuid,jsonb,bigint,uuid)', '852d50f3884509ac296ed385ccf6d0ff', 'public.save_categories(uuid,jsonb)', 'authenticated, service_role'),
    ('public.reorder_categories(uuid[],bigint,uuid)', '361394fb83dcb405b3deaff354e2766b', 'public.reorder_categories(uuid[])', 'authenticated, service_role'),
    ('fv_private.bump_categories_version()', 'b5c9a7f1f8bdb947dbb47c7c2e7204af', '', '')
    -- FINGERPRINTS-END
)
select 'fingerprint ' || fn as check,
       case when md5(pg_get_functiondef(to_regprocedure(fn))) = after_md5 then 'ok'
            else 'NOT AS EXPECTED: ' || coalesce(md5(pg_get_functiondef(to_regprocedure(fn))), 'absent') end as value
  from want
union all
select 'the old signature is gone: ' || old_sig,
       case when to_regprocedure(old_sig) is null then 'ok' else 'NOT AS EXPECTED' end
  from want where old_sig <> ''
union all
select 'who may run ' || fn || ': ' || case when may = '' then 'its owner only' else may end,
       case when coalesce((select string_agg(x.w, ', ' order by x.w collate "C")
                    from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                            from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                           where p.oid = to_regprocedure(want.fn) and a.grantee <> p.proowner) x), '') = may
            then 'ok' else 'NOT AS EXPECTED' end
  from want
union all
select 'the two columns are there',
       case when (select count(*) from pg_attribute where attrelid = 'public.course'::regclass and not attisdropped
                     and attname in ('categories_version', 'categories_version_xact')) = 2 then 'ok' else 'NOT AS EXPECTED' end
union all
select 'the trigger on category is there',
       case when (select count(*) from pg_trigger where tgrelid = 'public.category'::regclass and not tgisinternal
                     and tgname = 'category_list_version') = 1 then 'ok' else 'NOT AS EXPECTED' end
union all
select 'no class has a version below 0',
       case when not exists (select 1 from public.course where categories_version < 0) then 'ok' else 'NOT AS EXPECTED' end;
