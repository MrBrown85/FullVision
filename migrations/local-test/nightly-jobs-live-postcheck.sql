-- Read-only. After 2026120107_nightly_jobs_commit.sql. Expected: every row ok. The proof that matters comes the next
-- morning: cron.job_run_details shows both jobs succeeded (the last query).
select 'function as tested: ' || v.fn as what, md5(pg_get_functiondef(to_regprocedure(v.fn))) = v.md5 as ok
  from (values
            ('public.photo_lifecycle_nightly()', '76aa51008badb967db9eec0ae138d570'),
            ('public.grade_return_repair_nightly()', '42936da9b8bbf1d25eca30d1267cd099')
  ) as v(fn, md5)
union all
select 'no procedure in the app''s schemas carries a SET clause',
       not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                    where p.prokind = 'p' and p.proconfig is not null and n.nspname in ('public', 'student_submit', 'fv_private'))
union all
select 'the two jobs still call them', (select count(*) from cron.job
        where jobname in ('fv_photo_lifecycle_daily', 'fv_grade_return_repair_daily') and active
          and command in ('call public.photo_lifecycle_nightly()', 'call public.grade_return_repair_nightly()')) = 2;
-- The morning after: select j.jobname, d.status, d.start_time, d.return_message from cron.job_run_details d
--   join cron.job j on j.jobid = d.jobid where j.jobname like 'fv_%' order by d.start_time desc limit 20;
