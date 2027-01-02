-- The jobs the live database runs by itself (pg_cron), as it had them on Dec 31 2026. Times are UTC. Naming one again changes it.
-- A change to one is a change like any other: here, and in changes/.

begin;
-- What is past its days on the privacy page is deleted for good.
select cron.schedule('fv-clear-out', '47 3 * * *', 'call fv.clear_out()');
-- The files that leaves behind are taken out of storage.
select cron.schedule('fv-removal', '*/10 * * * *', 'select fv.removal_call()');
-- Apple is told of the sign-ins that leaves behind (functions/apple.sql).
select cron.schedule('fv-apple', '23 * * * *', 'select fv.apple_call()');
-- What is deleted for good is deleted from the old tables too, until those go (move/280-forget.sql).
select cron.schedule('fv-forget', '5-55/10 * * * *', 'call fv_move.forget_all()');

-- For the old tables, until they go.
select cron.schedule('fv_idempotency_cleanup', '*/15 * * * *', $$delete from public.fv_idempotency where created_at < now() - interval '30 days'$$);
select cron.schedule('fv_photo_lifecycle_daily', '27 10 * * *', 'call public.photo_lifecycle_nightly()');
select cron.schedule('fv_photo_removal', '*/10 * * * *', 'select public.photo_removal_call()');
select cron.schedule('fv_retention_cleanup_daily', '17 3 * * *', 'select public.fv_retention_cleanup()');

-- Kept but switched off, and to stay off: the clock between the old tables and the new (stopped for good Dec 29 2026), the app
-- icon count sent to a phone, and a repair of the old tables' returned grades.
select cron.schedule('fv-move-keep', '* * * * *', 'call fv_move.keep_all()');
select cron.schedule('fv_badge_push', '*/2 * * * *', 'select fv_private.badge_push_call()');
select cron.schedule('fv_badge_push_check', '41 * * * *', 'select fv_private.badge_push_check()');
select cron.schedule('fv_grade_return_repair_daily', '47 10 * * *', 'call public.grade_return_repair_nightly()');
select cron.alter_job(job_id := jobid, active := false) from cron.job
 where jobname in ('fv-move-keep', 'fv_badge_push', 'fv_badge_push_check', 'fv_grade_return_repair_daily');
commit;
