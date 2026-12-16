-- Read-only post-check, after the apply for migrations/2026121604_class_settings_newer_wins.sql (2026-12-16).
-- SELECTs only. Every row says ok. Run it with public on the search path, as Supabase's SQL tools do.
with want(fn, after_md5, old_sig, may) as (values
    -- FINGERPRINTS-BEGIN postcheck
    ('public.update_course(uuid,jsonb,uuid,bigint)', '51d286d05947530912dc21422b034fff', 'public.update_course(uuid,jsonb,uuid)', 'authenticated, service_role'),
    ('fv_private.class_settings_newer_since()', 'e6c9ec8e8b636db88ed9dbbdf8953724', '', 'authenticated, service_role')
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
select 'course.setting_changed is there',
       case when (select count(*) from pg_attribute where attrelid = 'public.course'::regclass and not attisdropped
                     and attname = 'setting_changed') = 1 then 'ok' else 'NOT AS EXPECTED' end
union all
select 'the marker holds one time for class settings, not in the future',
       case when (select count(*) from public.fv_newer_wins_marker where name = 'course_settings' and applied_at <= now()) = 1
            then 'ok' else 'NOT AS EXPECTED' end
union all
select 'the marker still holds its first row',
       case when (select count(*) from public.fv_newer_wins_marker where name = 'term_rating') = 1 then 'ok' else 'NOT AS EXPECTED' end;
