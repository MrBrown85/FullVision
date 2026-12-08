-- Read-only post-check, after the apply of migrations/2026120902_quiz_picture_sweep.sql (2026-12-08).
-- SELECTs only, catalog alone. Every row should say ok. Run it with public on the search path, as Supabase's SQL
-- tools do.
select check_name, case when good then 'ok' else 'NOT OK' end as result
  from (values
    -- FINGERPRINTS-BEGIN postcheck
    ('public.photo_lifecycle_nightly() is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public.photo_lifecycle_nightly()'))) = '651c0e6ddae2e8309d1e069a62a23f24'),
    ('public._quiz_picture_sweep_unsaved(uuid,timestamp with time zone) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public._quiz_picture_sweep_unsaved(uuid,timestamp with time zone)'))) = '8c1744fa06eb8e8263487a962f4cc346')
    -- FINGERPRINTS-END
    ,
    ('no API role may run _quiz_picture_sweep_unsaved',
     not has_function_privilege('anon', to_regprocedure('public._quiz_picture_sweep_unsaved(uuid,timestamp with time zone)'), 'execute')
     and not has_function_privilege('authenticated', to_regprocedure('public._quiz_picture_sweep_unsaved(uuid,timestamp with time zone)'), 'execute')
     and not has_function_privilege('service_role', to_regprocedure('public._quiz_picture_sweep_unsaved(uuid,timestamp with time zone)'), 'execute')),
    ('_quiz_picture_sweep_unsaved runs as its owner with its search path pinned',
     (select prosecdef and proconfig = array['search_path=public, pg_temp']
        from pg_proc where oid = to_regprocedure('public._quiz_picture_sweep_unsaved(uuid,timestamp with time zone)'))),
    ('photo_lifecycle_nightly has no SET clause (pg_cron runs it, and it commits)',
     (select proconfig is null from pg_proc where oid = to_regprocedure('public.photo_lifecycle_nightly()'))),
    ('the nightly job still calls photo_lifecycle_nightly',
     exists (select 1 from cron.job j where j.jobname = 'fv_photo_lifecycle_daily' and j.command = 'call public.photo_lifecycle_nightly()' and j.active))
  ) as v(check_name, good)
 order by check_name collate "C";
