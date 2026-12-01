-- Undo for migrations/2026113002_app_icon_push.sql (the App Icon Count's server).
-- Stops every push and forgets every phone that asked for one: the jobs, the functions, the table and the login
-- go. Nothing else in the database is touched. The app's own number on the icon (set while the app is open)
-- keeps working; only the pushes stop. Safe to run twice. Tested by migrations/local-test/badge_push.py (apply).
-- Before running it on live: undeploy badge-push (or remove its secrets) so nothing calls the dropped functions.
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $jobs$
begin
    if to_regclass('cron.job') is not null then
        if exists (select 1 from cron.job where jobname = 'fv_badge_push') then
            perform cron.unschedule('fv_badge_push');
        end if;
        if exists (select 1 from cron.job where jobname = 'fv_badge_push_check') then
            perform cron.unschedule('fv_badge_push_check');
        end if;
    end if;
end
$jobs$;

drop function if exists fv_private.badge_push_call();
drop function if exists fv_private.badge_push_check();
drop function if exists fv_private.badge_push_due(integer);
drop function if exists fv_private.badge_push_done(jsonb);
drop function if exists public.save_push_subscription(text, text, text, uuid);
drop function if exists public.delete_push_subscription(text, uuid);
drop function if exists student_submit.push_subscribe(text, text, text, text, text);
drop function if exists student_submit.push_unsubscribe(text, text, text);
drop function if exists public.fv_teacher_to_grade(uuid);
drop function if exists public._push_class_to_grade(uuid, uuid);
drop function if exists public._push_cell_graded(uuid, uuid, uuid, text);
drop function if exists student_submit._device_new_count(uuid);
drop table if exists public.push_subscription;
drop function if exists public._push_endpoint_ok(text);

do $login$
begin
    if exists (select 1 from pg_roles where rolname = 'fv_badge_push') then
        drop owned by fv_badge_push;
        drop role fv_badge_push;
    end if;
end
$login$;

notify pgrst, 'reload schema';

commit;
