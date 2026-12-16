-- 2026121607_class_settings_newer_wins.sql: a class's settings settle by the newer change, setting by setting
-- (2026-12-16). Applied Dec 16, 2026.
-- Step 3 of the move of teacher work kept only on a device to the server (docs/status/device-only-to-server.md), its
-- migration M16. Colin said yes to it on 2026-12-16 (design 5.2). A class's settings decide how its grades are worked
-- out: this file needs Colin's review (CLAUDE.md rule 2).
--
-- THIS FILE CHANGES NO SETTING OF ANY CLASS. It adds one column to course (empty on every row), one row to
-- 2026121601's marker table and one small function, and replaces update_course with the same function and one more
-- argument.
--
-- == What broke, and why this file ==
-- update_course writes whichever change arrives last. A phone that changed a setting on Friday while offline and
-- came back on Monday overwrote what the teacher set on a laptop on Saturday. 2026121601 fixed that for a student's
-- records and term ratings by letting the newer change win; class settings were left settling by arrival.
--
-- == What it changes ==
-- 1. course.setting_changed jsonb not null default '{}' (an object: the check course_setting_changed_object): for
--    each setting, when the change the row holds was made. No table is rewritten.
-- 2. update_course(p_course_id, p_patch, p_idempotency_key, p_made_ms_ago bigint default null). The change's time is
--    2026121601's fv_private.change_time(p_made_ms_ago): the server's clock less the age the app measured, so no
--    device's clock is trusted; with no age (the released app) it is now. The class's row is read locked (FOR NO KEY
--    UPDATE), so two saves of one class run one after the other. Each setting in the patch whose held change is
--    newer is left out of the write; the rest are written as before and their times kept. A setting changed at the
--    same instant goes to the later arrival. Different settings changed on two devices both stand.
--    A setting with no time of its own is taken to be no newer than the class's floor,
--    least(the row's updated_at, when this file was first applied): never updated_at alone, which every save of any
--    setting moves. The first write to a class after this file keeps that floor in setting_changed._floor, because
--    the write itself moves updated_at (2026121601's lesson).
--    A write whose every setting is older changes nothing but the row's updated_at and is not an error.
--    name, grade_level, grading_system, calc_method, timezone and level_order cannot be emptied by a patch (a null
--    keeps the value, as before); such a null is not counted as a change.
-- 3. fv_private.class_settings_newer_since(): when this file was first applied, read from a second row
--    ('course_settings') of public.fv_newer_wins_marker, inserted only if absent so a second run does not move it.
-- The old signature is dropped in the same transaction, as 2026121501 did.
--
-- == What it does to existing rows ==
-- Every course row gets an empty setting_changed. One row is added to public.fv_newer_wins_marker. No setting
-- changes.
--
-- == What applying it accepts ==
-- The app in teachers' browsers today sends no age: each of its saves counts as made when it arrives, which is
-- today's behaviour. An old app's queued save that arrives late can still overwrite a newer change, as today,
-- until that app is gone. The new app's older change to a setting no longer beats a newer one: that is the point,
-- and it means a setting saved on a device that was offline for days may not take effect. Nothing tells the teacher;
-- the device takes the server's value at its next load.
-- Grants are as before: a teacher (authenticated) and the service role; never a visitor (anon) or PUBLIC.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; 2026121601 is applied and its clock is as
-- tested; update_course is live's (md5 of pg_get_functiondef, public on the search path) or, on a second run, this
-- file's, and the only function of its name in public; the running role owns it and the two tables; a teacher and
-- the service role may run it, and no one else; it has no comment. Its last step checks everything came out as
-- written.
--
-- == What it does not depend on ==
-- Collation, locale: setting names are compared as jsonb keys and with "=", never sorted. Time zone: times are kept
-- as UTC text written with a fixed format, and read back as timestamptz. Version: the guard stops on anything but
-- 17. Search path: the file sets its own and each function keeps its own. No non-ASCII character and no backslash is
-- in the file.
--
-- == Counts read on live before the apply (local-test/class-settings-newer-wins-live-counts.sql, read-only) ==
--   select count(*) from course;                             the rows that take the default (no rewrite).
--   select count(*) from course where updated_at > now();    expected 0.
-- Not yet read on gradebook-prod.
--
-- == Locks ==
-- Adding a column with a constant default takes course's lock for an instant and rewrites nothing; the check
-- constraint reads every course row once under that lock (hundreds of rows). A 5 s lock timeout.
--
-- == How to apply ==
-- Only on the owner's OK (CLAUDE.md rule 1), after 2026121601. Tested on a throwaway PostgreSQL 17, ICU en-US
-- (local-test/sections/2026-12-16-class-settings-newer-wins.md).
--   0. local-test/class-settings-newer-wins-live-fingerprints.sql, read-only. Expected: no rows.
--   1. local-test/class-settings-newer-wins-live-precheck.sql, read-only. Expected: no rows.
--   2. This whole file as one migration named class_settings_newer_wins.
--   3. local-test/class-settings-newer-wins-live-postcheck.sql. Every row ok.
-- Apply it BEFORE the app's change is released: the app sends p_made_ms_ago with update_course, and against the old
-- function the first such save of a page load is refused and sent again without it (shared/change-age.js), which
-- also turns ages off for that page's other saves.
-- Undo: local-test/class-settings-newer-wins-stop.sql (the function back as it was; the column stays) and
-- local-test/class-settings-newer-wins-undo.sql (the full removal).
--
-- One transaction: all or nothing. Safe to run twice.
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

-- == 1. The checks, before anything changes ==
do $guard$
declare
    _f    record;
    _md5  text;
    _old  text;
    _new  text;
    _got  text;
    _me   oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    -- Relied on, as live has them.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relies
            ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
            ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
            ('fv_private.change_time(bigint)', 'a14aab459d4d7b19ee6eb5b4ba0d8db2')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- The one: live's (first run) or this file's (a second run), never both, never another of the name.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('update_course', 'public.update_course(uuid,jsonb,uuid)', 'd3395f642adf6bab91793182b5f099d9', 'public.update_course(uuid,jsonb,uuid,bigint)', '51d286d05947530912dc21422b034fff')
            -- FINGERPRINTS-END
        ) as v(name, old_sig, before, new_sig, becomes)
    loop
        _old := md5(pg_get_functiondef(to_regprocedure(_f.old_sig)));
        _new := md5(pg_get_functiondef(to_regprocedure(_f.new_sig)));
        if (select count(*) from pg_proc where proname = _f.name and pronamespace = 'public'::regnamespace) <> 1 then
            raise exception '% is not one function in public. Nothing was changed.', _f.name;
        end if;
        if _old is null and _new is null then
            raise exception 'neither % nor % is there: % is not live''s. Nothing was changed.', _f.old_sig, _f.new_sig, _f.name;
        end if;
        if _old is not null and _old <> _f.before then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.old_sig, _old, _f.before;
        end if;
        if _new is not null and _new <> _f.becomes then
            raise exception '% already exists, and is not as this file leaves it (found %): something else made it. Nothing was changed.', _f.new_sig, _new;
        end if;
        if (select proowner from pg_proc where proname = _f.name and pronamespace = 'public'::regnamespace) is distinct from _me then
            raise exception 'Run this as the owner of % (% is not). Nothing was changed.', _f.name, current_user;
        end if;
        if obj_description(to_regprocedure(_f.old_sig), 'pg_proc') is not null then
            raise exception '% has a comment, which dropping it would lose. Nothing was changed.', _f.old_sig;
        end if;
        select string_agg(w, ', ' order by w collate "C") into _got
          from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                  from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                 where p.oid = coalesce(to_regprocedure(_f.old_sig), to_regprocedure(_f.new_sig)) and a.grantee <> p.proowner) x;
        if _got is distinct from 'authenticated, service_role' then
            raise exception '% may be run by %, not authenticated, service_role as tested. Nothing was changed.', _f.name, coalesce(_got, 'its owner only');
        end if;
    end loop;
    for _f in
        select c.relname, c.relowner from pg_class c
         where c.relnamespace = 'public'::regnamespace and c.relname in ('course', 'fv_newer_wins_marker')
    loop
        if _f.relowner is distinct from _me then
            raise exception 'Run this as the owner of % (% is not). Nothing was changed.', _f.relname, current_user;
        end if;
    end loop;
    if to_regclass('public.fv_newer_wins_marker') is null then
        raise exception '2026121601 (the newer change wins) is not applied: no public.fv_newer_wins_marker. Nothing was changed.';
    end if;
end
$guard$;

-- == 2. The column, and when this file was first applied ==
alter table public.course add column if not exists setting_changed jsonb not null default '{}'::jsonb;
do $c$
begin
    if not exists (select 1 from pg_constraint where conname = 'course_setting_changed_object'
                      and conrelid = 'public.course'::regclass) then
        alter table public.course
            add constraint course_setting_changed_object check (jsonb_typeof(setting_changed) = 'object');
    end if;
end
$c$;

insert into public.fv_newer_wins_marker (name, applied_at) values ('course_settings', now())
on conflict (name) do nothing;

create or replace function fv_private.class_settings_newer_since()
 returns timestamptz
 language sql
 stable
 security definer
 set search_path to 'pg_catalog', 'pg_temp'
as $function$
    -- Owner only by its table: no role can read the row but through this. It names no row of any teacher's.
    select applied_at from public.fv_newer_wins_marker where name = 'course_settings';
$function$;
revoke all on function fv_private.class_settings_newer_since() from public, anon, authenticated, service_role;
grant execute on function fv_private.class_settings_newer_since() to authenticated, service_role;

-- == 3. update_course: a class's settings, the newer change to each one winning ==
drop function if exists public.update_course(uuid, jsonb, uuid);
CREATE OR REPLACE FUNCTION public.update_course(p_course_id uuid, p_patch jsonb, p_idempotency_key uuid DEFAULT NULL::uuid, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _cached jsonb;
    _at timestamptz;
    _held jsonb;
    _updated timestamptz;
    _floor timestamptz;
    _key text;
begin
    if (select auth.uid()) is null then
        raise exception 'not authenticated' using errcode = 'PT401';
    end if;

    _cached := fv_idem_check(p_idempotency_key, 'update_course');
    if _cached is not null then
        return;
    end if;

    -- The newer change to each setting wins. The time of this one: the server's clock less the age the app measured.
    _at := fv_private.change_time(p_made_ms_ago);
    select setting_changed, updated_at into _held, _updated from course where id = p_course_id for no key update;
    if not found then
        raise exception 'course not found' using errcode = 'P0002';
    end if;
    -- A setting with no time of its own is no newer than the floor: never updated_at alone, which every save moves.
    _floor := coalesce((_held->>'_floor')::timestamptz, least(_updated, fv_private.class_settings_newer_since()));
    if not (_held ? '_floor') then
        _held := _held || jsonb_build_object('_floor', to_char(_floor at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
    end if;
    if jsonb_typeof(p_patch) = 'object' then
        for _key in select k from jsonb_object_keys(p_patch) k
                     where k = any (array['name', 'grade_level', 'description', 'color', 'block', 'grading_system',
                           'calc_method', 'decay_weight', 'timezone', 'late_work_policy', 'grading_scale',
                           'category_weights', 'round_percent', 'reporting_terms', 'recent_score_limit', 'level_order',
                           'folders_count_as_one', 'courses_count_equally', 'student_page_enabled', 'return_grades',
                           'curriculum_tags'])
        loop
            if _key = any (array['name', 'grade_level', 'grading_system', 'calc_method', 'timezone', 'level_order'])
               and jsonb_typeof(p_patch->_key) = 'null' then
                continue;   -- a null keeps these as they are: not a change
            end if;
            if _at < coalesce((_held->>_key)::timestamptz, _floor) then
                p_patch := p_patch - _key;   -- the row holds a newer change to this setting
            else
                _held := _held || jsonb_build_object(_key, to_char(_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
            end if;
        end loop;
    end if;

    update course set
        name             = coalesce(p_patch->>'name',             name),
        grade_level      = coalesce(p_patch->>'grade_level',      grade_level),
        description      = case when p_patch ? 'description'
                                then p_patch->>'description'
                                else description end,
        color            = case when p_patch ? 'color'
                                then p_patch->>'color'
                                else color end,
        block            = case when p_patch ? 'block'
                                then nullif(btrim(p_patch->>'block'), '')
                                else block end,
        grading_system   = coalesce(p_patch->>'grading_system',   grading_system),
        calc_method      = coalesce(p_patch->>'calc_method',      calc_method),
        decay_weight     = case when p_patch ? 'decay_weight'
                                then (p_patch->>'decay_weight')::numeric
                                else decay_weight end,
        timezone         = coalesce(p_patch->>'timezone',         timezone),
        late_work_policy = case when p_patch ? 'late_work_policy'
                                then p_patch->>'late_work_policy'
                                else late_work_policy end,
        grading_scale    = case when p_patch ? 'grading_scale'
                                then nullif(p_patch->'grading_scale', 'null'::jsonb)
                                else grading_scale end,
        category_weights = case when p_patch ? 'category_weights'
                                then nullif(p_patch->'category_weights', 'null'::jsonb)
                                else category_weights end,
        round_percent    = case when p_patch ? 'round_percent'
                                then (p_patch->>'round_percent')::boolean
                                else round_percent end,
        reporting_terms  = case when p_patch ? 'reporting_terms'
                                then nullif(p_patch->'reporting_terms', 'null'::jsonb)
                                else reporting_terms end,
        recent_score_limit = case when p_patch ? 'recent_score_limit'
                                then (p_patch->>'recent_score_limit')::smallint
                                else recent_score_limit end,
        level_order      = coalesce(p_patch->>'level_order',      level_order),
        folders_count_as_one = case when p_patch ? 'folders_count_as_one'
                                then coalesce((p_patch->>'folders_count_as_one')::boolean, true)
                                else folders_count_as_one end,
        courses_count_equally = case when p_patch ? 'courses_count_equally'
                                then coalesce((p_patch->>'courses_count_equally')::boolean, false)
                                else courses_count_equally end,
        student_page_enabled = case when p_patch ? 'student_page_enabled'
                                then coalesce((p_patch->>'student_page_enabled')::boolean, false)
                                else student_page_enabled end,
        return_grades    = case when p_patch ? 'return_grades'
                                then nullif(p_patch->>'return_grades', '')
                                else return_grades end,
        curriculum_tags  = case when p_patch ? 'curriculum_tags'
                                then case when jsonb_typeof(p_patch->'curriculum_tags') = 'array'
                                          then array(select jsonb_array_elements_text(p_patch->'curriculum_tags'))
                                          else null end
                                else curriculum_tags end,
        setting_changed  = _held,
        updated_at       = now()
    where id = p_course_id;

    if not found then
        raise exception 'course not found' using errcode = 'P0002';
    end if;

    perform fv_idem_store(p_idempotency_key, 'update_course', jsonb_build_object('id', p_course_id));
end;
$function$;
revoke all on function public.update_course(uuid, jsonb, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.update_course(uuid, jsonb, uuid, bigint) to authenticated, service_role;

-- == 4. The last check: everything as written ==
do $final$
declare
    _f    record;
    _md5  text;
    _got  text;
    _bad  text[] := '{}';
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN after
            ('public.update_course(uuid,jsonb,uuid,bigint)', '51d286d05947530912dc21422b034fff', 'public.update_course(uuid,jsonb,uuid)', 'authenticated, service_role'),
            ('fv_private.class_settings_newer_since()', 'e6c9ec8e8b636db88ed9dbbdf8953724', '', 'authenticated, service_role')
            -- FINGERPRINTS-END
        ) as v(fn, becomes, old_sig, may)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.becomes then
            _bad := _bad || format('%s has md5 %s, not %s', _f.fn, _md5, _f.becomes);
        end if;
        if _f.old_sig <> '' and to_regprocedure(_f.old_sig) is not null then
            _bad := _bad || format('%s is still there', _f.old_sig);
        end if;
        select string_agg(w, ', ' order by w collate "C") into _got
          from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                  from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                 where p.oid = to_regprocedure(_f.fn) and a.grantee <> p.proowner) x;
        if coalesce(_got, '') is distinct from _f.may then
            _bad := _bad || format('grant: %s may be run by %s, not %s', _f.fn, coalesce(_got, 'its owner only'), _f.may);
        end if;
    end loop;
    if (select count(*) from pg_attribute
         where attrelid = 'public.course'::regclass and attnum > 0 and not attisdropped
           and attname = 'setting_changed') <> 1 then
        _bad := _bad || 'the new column is missing'::text;
    end if;
    if (select count(*) from public.fv_newer_wins_marker where name = 'course_settings') <> 1 then
        _bad := _bad || 'the marker row is missing'::text;
    end if;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

-- PostgREST reads the new argument at once, not at its next schema reload.
notify pgrst, 'reload schema';

commit;
