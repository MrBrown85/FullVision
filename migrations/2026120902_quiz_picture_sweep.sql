-- Quiz pictures never saved: the nightly run sweeps them (2026-12-08). NOT APPLIED. A follow-up to 2026120804
-- (docs/decisions/2026-12-08-quiz-pictures.md, point 8; this change: docs/decisions/2026-12-08-quiz-picture-sweep.md).
-- After 2026120804 (live). Independent of 2026120901, which patches save_quiz and the student's quiz functions: this
-- file touches neither, and relies on neither.
--
-- == Why ==
-- A quiz_picture row a teacher uploaded that no question of its quiz names (the form was cancelled, or the question
-- was changed before the picture's start landed), or one still 'uploading' that no question names, is swept today only
-- by _quiz_picture_sweep, which start_quiz_picture_upload runs: the next time a picture is added to that same quiz. A
-- quiz no picture is added to again keeps its leftovers, and their files, for good. The nightly run now sweeps them.
--
-- == What it adds ==
--   public._quiz_picture_sweep_unsaved(class, now)   one class's pictures no question of their quiz names (archived
--       questions count), started over a day before now, uploading or ready: the class's lock first
--       (_grade_return_lock_first, as every write to the class takes it), then each such row deleted. A row another
--       session has locked is passed by (for update skip locked) and swept the next night, so the run never waits on a
--       picture row while it holds the class's lock. The existing trigger quiz_picture_removed queues each file in
--       submission_file_removal (bucket quiz-pictures, reason quiz_picture_unsaved), exactly as 0804's removal path
--       does; the edge function's removal worker deletes it. Logged in photo_check_log as kind 'expired' with
--       {"quiz_pictures": n}, as handouts never finished are. How many went. No API role may run it.
--
-- == What it changes that exists ==
--   public.photo_lifecycle_nightly   after its loop over classes, a second loop over every class with such a
--       picture: one transaction a class, ten seconds' lock timeout, a failure logged as an error and counted (the run
--       still raises at its end, as for any failed part), as the first loop does. Patched by one exact edit, only if
--       it is exactly as live has it; nothing else in it changes.
--
-- == What it never touches ==
-- A picture a question of its quiz names, whatever its status; a picture started less than a day ago; any other
-- table's rows but submission_file_removal (one row a swept picture) and photo_check_log (one row a class).
--
-- == What it does to existing rows ==
-- Nothing when applied. The first night after it, every picture the pre-check counts is deleted and its file queued
-- for removal. Read on live, read-only, 2026-12-08: 0 pictures in all, so 0 the first night.
--
-- == What applying it accepts ==
-- A picture no question names is deleted a day after its start, with its file. A teacher who keeps a quiz's form
-- open for over a day after a picture's start, without saving a question naming it, loses that picture, as 0804's
-- own sweep already does when another picture is added. A class in the trash is swept too (its pictures no
-- question names were never shown anywhere).
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; the running role owns photo_lifecycle_nightly
-- and quiz_picture; 2026120804 is applied (quiz_picture and its trigger quiz_picture_removed as 0804 made them);
-- every function it calls or patches is the one it was tested against (md5 of pg_get_functiondef, public on the
-- search path); photo_check_log still takes the kind 'expired'; no other function has the new one's name. Its last
-- step checks everything came out as written.
--
-- == What it does not depend on ==
-- Collation and locale: a picture's id is compared as text under collate "C", nothing is sorted as text. Time zone:
-- the day is now() less one day. Version: the guard stops on anything but 17. Search path: the file sets its own, the
-- new function pins its own, and the new loop in the procedure (which has no SET clause, as pg_cron calls it) names
-- every table and function with its schema. The applying role: its ownership is checked; grants are set by name. No
-- backslash and no non-ASCII character is in the file.
--
-- == Locks ==
-- Applying it: replacing the procedure and making the function take no table lock; a run of the nightly job already
-- going keeps its old text. The nightly run: one class a transaction, holding nothing when it starts; the class's lock
-- first, then the picture rows, passing by any another session holds. So it never waits on a picture row, and holds
-- nothing while it waits for the class's lock: it cannot be one side of a deadlock. save_quiz,
-- start_quiz_picture_upload, finish_quiz_picture_upload and set_quiz_picture_description take the class's lock before
-- any picture row too. Rehearsed against each of them, removing a quiz and delete_assessment, in both orders; written
-- with the picture rows locked before the class's lock, the sweep deadlocks with start_quiz_picture_upload.
--
-- == How to apply ==
-- Only on the owner's OK (rule 1). Tested on a throwaway PostgreSQL 17, ICU en-US and C
-- (local-test/sections/2026-12-08-quiz-picture-sweep.md).
--   0. local-test/quiz-picture-sweep-live-fingerprints.sql, read-only. Expected: no rows.
--   1. local-test/quiz-picture-sweep-live-precheck.sql, read-only. Expected: no row NOT OK; its count rows say what
--      the first night sweeps.
--   2. This whole file as one migration named quiz_picture_sweep.
--   3. local-test/quiz-picture-sweep-live-postcheck.sql. Every row ok.
-- Undo: local-test/quiz-picture-sweep-undo.sql puts the procedure back, byte for byte, and drops the function. A file
-- already queued stays queued (its row is gone).
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $guard$
declare
    _f   record;
    _md5 text;
    _c   text;
    _me  oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    if to_regclass('public.quiz_picture') is null
       or not exists (select 1 from pg_trigger t
                       where t.tgrelid = 'public.quiz_picture'::regclass and t.tgname = 'quiz_picture_removed' and not t.tgisinternal
                         and t.tgenabled = 'O' and t.tgtype = 9 and t.tgfoid = to_regprocedure('public._quiz_picture_removed()')) then
        raise exception '2026120804_quiz_pictures.sql is not applied, or its trigger quiz_picture_removed is not as it made it: apply it first. Nothing was changed.';
    end if;
    if (select proowner from pg_proc where oid = to_regprocedure('public.photo_lifecycle_nightly()')) is distinct from _me
       or (select relowner from pg_class where oid = to_regclass('public.quiz_picture')) is distinct from _me then
        raise exception 'Run this as the owner of photo_lifecycle_nightly and quiz_picture (% is not). Nothing was changed.', current_user;
    end if;
    select string_agg(attname || ' ' || format_type(atttypid, atttypmod), ', ' order by attnum) into _c
      from pg_attribute where attrelid = 'public.quiz_picture'::regclass and attnum > 0 and not attisdropped;
    if _c is distinct from 'id uuid, assessment_id uuid, course_id uuid, description text, mime text, bytes integer, status text, created_at timestamp with time zone, updated_at timestamp with time zone' then
        raise exception 'quiz_picture is not as 2026120804 made it (found %). Nothing was changed.', _c;
    end if;
    if (select pg_get_constraintdef(c.oid) from pg_constraint c
         where c.conrelid = 'public.photo_check_log'::regclass and c.conname = 'photo_check_log_kind_check')
       is distinct from 'CHECK ((kind = ANY (ARRAY[''keep_photos_until''::text, ''expired''::text, ''stray_queued''::text, ''stray_other_name''::text, ''missing_file''::text, ''error''::text])))' then
        raise exception 'photo_check_log''s kinds are not the ones this file was written against. Nothing was changed.';
    end if;
    -- What the new code calls, as live has it.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relied
            ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
            ('public._grade_return_lock(uuid)', '530dca441198b1546a4ec4967cd83b9f'),
            ('public._photo_log(uuid,text,integer,jsonb)', '53859922b32f0e4f2da95052edc130e2'),
            ('public._quiz_picture_removed()', '753430c306d8a145ff4e5df697ed2642'),
            ('public._quiz_picture_path(uuid,uuid,uuid,text)', 'beedb8f04c87569ba6ce38491332da12'),
            ('public._quiz_picture_bucket()', '1cbb96831723870e73d8a40832a2cd74')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- Patched: as live has it, or as this file leaves it (a second run).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('public.photo_lifecycle_nightly()', '18251ff27e181b468803616208e46931', '651c0e6ddae2e8309d1e069a62a23f24')
            -- FINGERPRINTS-END
        ) as v(fn, before, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.before and _md5 <> _f.becomes then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.before;
        end if;
    end loop;
    -- New: absent, or as this file leaves it.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN new
            ('public._quiz_picture_sweep_unsaved(uuid,timestamp with time zone)', '8c1744fa06eb8e8263487a962f4cc346')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> 'absent' and _md5 <> _f.becomes then
            raise exception '% already exists, and is not as this file leaves it (found %). Nothing was changed.', _f.fn, _md5;
        end if;
    end loop;
    select string_agg(p.oid::regprocedure::text, ', ' order by p.oid::regprocedure::text collate "C") into _c
      from pg_proc p
     where p.proname = '_quiz_picture_sweep_unsaved'
       and p.oid is distinct from to_regprocedure('public._quiz_picture_sweep_unsaved(uuid,timestamp with time zone)');
    if _c is not null then
        raise exception 'a function named _quiz_picture_sweep_unsaved with other arguments or in another schema is there (%). Nothing was changed.', _c;
    end if;
end
$guard$;

-- == 1. One class's pictures no question names, a day after their start ==
create or replace function public._quiz_picture_sweep_unsaved(p_course_id uuid, p_now timestamptz)
 returns integer
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
    _n int;
begin
    -- The class's lock first, as every write to the class takes it: a save naming a picture either committed before
    -- (and is seen below) or waits until this commits.
    perform _grade_return_lock_first(p_course_id);
    perform set_config('fv.quiz_picture_removal_reason', 'quiz_picture_unsaved', true);
    -- A row another session holds is passed by, never waited on: the next night takes it.
    with gone as (
        delete from quiz_picture p
         where p.id in (select x.id from quiz_picture x
                         where x.course_id = p_course_id
                           and x.created_at < p_now - interval '1 day'
                           and not exists (select 1 from quiz_question q
                                            where q.assessment_id = x.assessment_id
                                              and (q.body->>'picture') = x.id::text collate "C")
                           for update of x skip locked)
        returning 1
    )
    select count(*) into _n from gone;
    perform set_config('fv.quiz_picture_removal_reason', '', true);
    if _n > 0 then
        perform _photo_log(p_course_id, 'expired', _n, jsonb_build_object('quiz_pictures', _n));
    end if;
    return _n;
end;
$function$;

revoke all on function public._quiz_picture_sweep_unsaved(uuid, timestamptz) from public, anon, authenticated, service_role;
comment on function public._quiz_picture_sweep_unsaved(uuid, timestamptz) is
    'Quiz picture sweep (2026120902): one class''s quiz pictures no question of their quiz names, started over a day before p_now, deleted after the class''s lock (their files queued by quiz_picture_removed). Called by photo_lifecycle_nightly only.';

-- == 2. The nightly run calls it for every class with one, after its loop over classes ==
do $patch$
declare
    _fn   constant text := 'public.photo_lifecycle_nightly()';
    _find constant text := '        commit;
    end loop;
';
    _with constant text := '        commit;
    end loop;
    -- 2026120902: quiz pictures no question names, a day after their start, in every class with one: one class a
    -- transaction, its lock first (public._quiz_picture_sweep_unsaved); each file is queued by the row''s trigger.
    for _course in
        select distinct p.course_id from public.quiz_picture p
         where p.created_at < now() - interval ''1 day''
           and not exists (select 1 from public.quiz_question q
                            where q.assessment_id = p.assessment_id
                              and (q.body->>''picture'') = p.id::text collate pg_catalog."C")
         order by 1
    loop
        begin
            perform set_config(''lock_timeout'', ''10s'', true);
            perform public._quiz_picture_sweep_unsaved(_course, now());
        exception when others then
            get stacked diagnostics _state = returned_sqlstate, _msg = message_text;
            perform public._photo_log(_course, ''error'', 1, jsonb_build_object(''sqlstate'', _state, ''message'', _msg));
            _failed := _failed + 1;
        end;
        commit;
    end loop;
';
    _def  text := pg_get_functiondef(to_regprocedure(_fn));
    _hits int;
begin
    if md5(_def) = (select v.becomes from (values
        -- FINGERPRINTS-BEGIN patched
        ('public.photo_lifecycle_nightly()', '651c0e6ddae2e8309d1e069a62a23f24')
        -- FINGERPRINTS-END
        ) as v(fn, becomes) where v.fn = _fn) then
        return;   -- a second run: already as this file leaves it
    end if;
    _hits := (length(_def) - length(replace(_def, _find, ''))) / length(_find);
    if _hits <> 1 then
        raise exception '% has % matches for the edit, expected 1. Nothing was changed.', _fn, _hits;
    end if;
    execute replace(_def, _find, _with);
end
$patch$;

-- == 3. Everything came out as written ==
do $lastcheck$
declare
    _f record;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN check
            ('public._quiz_picture_sweep_unsaved(uuid,timestamp with time zone)', '8c1744fa06eb8e8263487a962f4cc346'),
            ('public.photo_lifecycle_nightly()', '651c0e6ddae2e8309d1e069a62a23f24')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        if coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent') <> _f.becomes then
            raise exception '% did not come out as written. Nothing was changed.', _f.fn;
        end if;
    end loop;
    if has_function_privilege('anon', 'public._quiz_picture_sweep_unsaved(uuid,timestamp with time zone)', 'execute')
       or has_function_privilege('authenticated', 'public._quiz_picture_sweep_unsaved(uuid,timestamp with time zone)', 'execute')
       or has_function_privilege('service_role', 'public._quiz_picture_sweep_unsaved(uuid,timestamp with time zone)', 'execute') then
        raise exception 'an API role can run _quiz_picture_sweep_unsaved. Nothing was changed.';
    end if;
    if (select proconfig from pg_proc where oid = 'public.photo_lifecycle_nightly()'::regprocedure) is not null then
        raise exception 'photo_lifecycle_nightly has a SET clause: pg_cron could not run it. Nothing was changed.';
    end if;
end
$lastcheck$;

commit;
