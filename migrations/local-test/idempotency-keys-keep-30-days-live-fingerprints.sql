-- Read-only fingerprint check, before the apply for migrations/2026121502_idempotency_keys_keep_30_days.sql (2026-12-15).
-- One SELECT on pg_cron's own table. It returns a row only when the job fv_idempotency_cleanup is not as the file
-- was written against (20260423_write_path_idempotency.sql, section 3): no rows means as expected.
with want(command, schedule) as (values
    ($c$delete from public.fv_idempotency where created_at < now() - interval '24 hours'$c$, '*/15 * * * *')
),
job as (
    select count(*) over () as n, j.jobname, j.command, j.schedule, j.active
      from cron.job j where j.jobname = 'fv_idempotency_cleanup'
)
select coalesce(job.jobname, 'fv_idempotency_cleanup') as job, coalesce(job.n, 0) as jobs_of_the_name,
       job.command, job.schedule, job.active
  from want left join job on true
 where job.n is distinct from 1 or job.command is distinct from want.command
    or job.schedule is distinct from want.schedule or job.active is distinct from true;
