-- Read-only pre-check, before the apply of migrations/2026120902_quiz_picture_sweep.sql (2026-12-08).
-- SELECTs only. Each row is a check (result ok or NOT OK) or a count (result count). Ready means no row NOT OK. The
-- count rows say what the first night after the apply sweeps: the pictures no question of their quiz names, started
-- over a day ago, and the classes they are in. Run it with public on the search path, as Supabase's SQL tools do.
with want(sig, md5) as (values
    -- FINGERPRINTS-BEGIN precheck
    ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
    ('public._grade_return_lock(uuid)', '530dca441198b1546a4ec4967cd83b9f'),
    ('public._photo_log(uuid,text,integer,jsonb)', '53859922b32f0e4f2da95052edc130e2'),
    ('public._quiz_picture_removed()', '753430c306d8a145ff4e5df697ed2642'),
    ('public._quiz_picture_path(uuid,uuid,uuid,text)', 'beedb8f04c87569ba6ce38491332da12'),
    ('public._quiz_picture_bucket()', '1cbb96831723870e73d8a40832a2cd74'),
    ('public.photo_lifecycle_nightly()', '18251ff27e181b468803616208e46931')
    -- FINGERPRINTS-END
),
unsaved as (
    select p.* from public.quiz_picture p
     where p.created_at < now() - interval '1 day'
       and not exists (select 1 from public.quiz_question q
                        where q.assessment_id = p.assessment_id and (q.body->>'picture') = p.id::text collate "C")
),
checks(check_name, value, good) as (
    select 'fingerprint ' || w.sig, coalesce(md5(pg_get_functiondef(to_regprocedure(w.sig))), 'absent'),
           md5(pg_get_functiondef(to_regprocedure(w.sig))) is not distinct from w.md5
      from want w
    union all
    select 'quiz_picture and its trigger quiz_picture_removed are there (2026120804)', '',
           exists (select 1 from pg_trigger t
                    where t.tgrelid = to_regclass('public.quiz_picture') and t.tgname = 'quiz_picture_removed'
                      and not t.tgisinternal and t.tgenabled = 'O' and t.tgtype = 9
                      and t.tgfoid = to_regprocedure('public._quiz_picture_removed()'))
    union all
    select 'no function named _quiz_picture_sweep_unsaved yet', coalesce(string_agg(p.oid::regprocedure::text, ', '), ''),
           count(*) = 0
      from pg_proc p where p.proname = '_quiz_picture_sweep_unsaved'
    union all
    select 'photo_check_log takes the kind expired', '',
           (select pg_get_constraintdef(c.oid) from pg_constraint c
             where c.conrelid = 'public.photo_check_log'::regclass and c.conname = 'photo_check_log_kind_check')
           = 'CHECK ((kind = ANY (ARRAY[''keep_photos_until''::text, ''expired''::text, ''stray_queued''::text, ''stray_other_name''::text, ''missing_file''::text, ''error''::text])))'
    union all
    select 'the nightly job calls photo_lifecycle_nightly', coalesce(string_agg(j.command, '; '), 'none'),
           count(*) = 1 and bool_and(j.command = 'call public.photo_lifecycle_nightly()' and j.active)
      from cron.job j where j.jobname = 'fv_photo_lifecycle_daily'
    union all
    select 'PostgreSQL major version 17', current_setting('server_version_num'),
           current_setting('server_version_num')::int / 10000 = 17
    union all
    select 'the role running this owns photo_lifecycle_nightly and quiz_picture', current_user::text,
           (select proowner from pg_proc where oid = to_regprocedure('public.photo_lifecycle_nightly()'))
               = (select oid from pg_roles where rolname = current_user)
           and (select relowner from pg_class where oid = to_regclass('public.quiz_picture'))
               = (select oid from pg_roles where rolname = current_user)
)
select r.check_name, r.value, r.result
  from (select check_name, value, case when good then 'ok' else 'NOT OK' end as result, case when good then 1 else 0 end as k from checks
        union all
        select 'the first night sweeps: pictures', count(*)::text, 'count', 2 from unsaved
        union all
        select 'the first night sweeps: of them still uploading', count(*) filter (where status = 'uploading')::text, 'count', 2 from unsaved
        union all
        select 'the first night sweeps: classes', count(distinct course_id)::text, 'count', 2 from unsaved
        union all
        select 'quiz pictures in all', count(*)::text, 'count', 2 from public.quiz_picture) r
 order by r.k, r.check_name collate "C";
