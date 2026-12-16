-- 2026121601_newer_change_wins.sql: the newer change wins, whichever device connects last (2026-12-16). Applied Dec 16, 2026.
-- Step 1 of the move of teacher work kept only on a device to the server (docs/status/device-only-to-server.md), its
-- migration M9. Colin's call, Dec 15 and 16: a laptop edited offline at 9, the school PC at 10, the laptop back online
-- at 11 keeps the 10 o'clock change.
--
-- THIS FILE REWRITES NO EXISTING ROW AND CHANGES NO GRADE. It adds five empty columns and one one-row table, replaces
-- six save functions with the same function and one more argument, and replaces two read functions in place.
--
-- == What broke, and why this file ==
-- Six saves settle by arrival: the last one to reach the server wins. A device that was offline sends its old edits
-- when it reconnects, so an older goal, reflection, self-assessment, report layout, term comment or attendance
-- total lands on top of a newer one made on another device, with no sign. And one deletion left no trace: a cleared
-- Core Competency self-assessment was deleted, so an older edit arriving later brought it back.
--
-- == What it changes ==
-- 1. fv_private.change_time(p_made_ms_ago bigint): the server's own clock, less the age a device says its change has.
--    A device never sends a time, only how many milliseconds ago the change was made, so a device clock that is wrong
--    by a fixed amount cancels out. No age (null) or a negative one is "now": exactly today's behaviour, and what the
--    released app sends. An age over 180 days (15,552,000,000 ms) counts as exactly 180 days, never as now.
-- 2. fv_private.newer_wins_since(): when this file was first applied, kept in the one-row table
--    public.fv_newer_wins_marker (row 'term_rating') so a second run does not move it. No role but the owner can
--    read or write that table (row security on, no policy, no grant); the function is SECURITY DEFINER.
-- 3. changed_at timestamptz on goal, reflection, core_self_assessment and report_config (null on every existing
--    row), and term_rating.field_changed jsonb not null default '{}' (an object: the check
--    term_rating_field_changed_object). No table is rewritten.
-- 4. upsert_goal, upsert_reflection, upsert_core_self_assessment and save_report_config gain
--    p_made_ms_ago bigint default null beside p_idempotency_key. Each works out _at = change_time(p_made_ms_ago) and
--    writes only when _at is the same as or later than the change the row holds (changed_at, or updated_at for a row
--    from before this file). An older write changes nothing and is not an error: it answers as if it had saved (the
--    row's id), and that answer is stored under its idempotency key.
-- 5. upsert_core_self_assessment no longer deletes a row whose level, text and goal are all empty: it keeps the row,
--    emptied, with its changed_at, so an older edit cannot bring back what a newer change removed. It still answers
--    null. An empty save for a student the caller does not own writes nothing and answers null, as the delete did.
--    It locks the student's row first (FOR KEY SHARE, the lock its insert's foreign key check takes anyway), as the
--    student's questionnaire answer does (FOR UPDATE), so the two never hold what the other waits for.
-- 6. save_term_rating and save_term_attendance gain the same argument and settle group by group: field_changed
--    holds, for each group of fields a teacher changes together, the time of the change the row holds.
--      comment              narrative_html, approved, draft_meta
--      basis                reporting_basis, ie_deadline
--      habits, work_habits_rating, participation_rating, social_traits, dimensions, strength_tags, growth_tags,
--      mention_assessments, mention_observations     each its own payload key
--      attendance           save_term_attendance's two totals
--    A group in the payload older than the one held is taken out of the payload; the rest of the function runs on what
--    is left, unchanged. With every group taken out it writes nothing and answers the row's id. A group with no time of
--    its own is taken to be no newer than the row's floor, least(the row's updated_at, newer_wins_since()): never the
--    row's updated_at alone, which every save of any group moves. The first write to a row after this file keeps that
--    floor in field_changed._floor, because the write itself moves updated_at: without it a change made after the
--    row's last write and before the file (a comment typed on Saturday on a row last saved Friday) would be dropped
--    once any other group had been saved. A row made after the file gets none on its insert. Both functions take one transaction lock per student and term
--    (pg_advisory_xact_lock) and then read the row FOR UPDATE, so two saves of one rating run one after the other,
--    a rating's first two saves included (FOR UPDATE alone locks nothing when there is no row yet).
-- 7. A trigger on core_self_assessment (core_self_assessment_changed_at, fv_private.core_self_changed_at()) stamps
--    changed_at with now() on an insert that gives none, on an update that changes level, body or goal and leaves
--    changed_at as it was, and on any update that would leave it null. That is the student's questionnaire answer
--    (student_submit's own insert, not edited here): it counts as a change made when it arrives. A second trigger,
--    course_sync_cursor_core_self_assessment_student_records, moves the class's version as goal's and reflection's do,
--    so another device learns of a self-assessment.
-- 8. list_course_core_self_assessments leaves emptied rows out and gives coalesce(changed_at, updated_at) as each
--    entry's date; list_course_goal_dates gives the same and leaves out a goal whose body is empty.
-- Each old signature of the six is dropped in the same transaction (PostgREST picks a function by its argument names;
-- two of one name would make every call ambiguous), as 2026121501 did.
--
-- == What it does to existing rows ==
-- Nothing is rewritten. Every existing row gets a null changed_at (its updated_at stands in) or an empty
-- field_changed. One row is added to the new table public.fv_newer_wins_marker.
--
-- == What applying it accepts ==
-- The app in teachers' browsers today calls the six with p_idempotency_key and no p_made_ms_ago: each call finds the
-- new function and is treated as made on arrival, as today. From then on a cleared self-assessment is kept as an
-- emptied row, not deleted. Grants are as before: a teacher (authenticated) and the service role may run each of the
-- six; a visitor (anon) and PUBLIC may not. The student page's roles (fv_student_submit, fv_teacher_cards) gain and
-- lose nothing: they call none of these, and both new trigger functions are SECURITY DEFINER.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; the functions it relies on are live's; each of
-- the six is 2026121501's function (md5 of pg_get_functiondef, public on the search path) or, on a second run, this
-- file's, and the only function of its name in public; the running role owns it; a teacher and the service role may
-- run it, and no one else; it has no comment; the two read functions are live's or this file's. Its last step checks
-- that everything came out as written.
--
-- == What it does not depend on ==
-- Collation, locale: nothing is sorted or compared as text but md5s (collate "C"). Time zone: a time is kept in
-- field_changed as UTC text written with to_char(... at time zone 'UTC') and read back with its Z; an age is taken
-- off the clock in seconds, never in days. Version: the guard stops on anything but 17. Search path: the file sets
-- its own and each function keeps its own. The applying role: ownership is checked, and each function's grants are
-- set from nothing. No non-ASCII character and no backslash-u is in the file; the only backslashes are in
-- save_term_rating's date pattern, as live has it, and the last check compares each function's md5.
--
-- == Counts read on live before the apply (local-test/newer-change-wins-live-counts.sql, read-only) ==
--   select count(*) from core_self_assessment where level is null and body is null and goal is null;
--       emptied self-assessments, which the new read leaves out. Expected 0 (a cleared one is deleted today).
--   select count(*) from goal where btrim(body) = '';
--       goals with no words, whose date the new read leaves out. Any number.
--   select count(*) from <each of the five tables> where updated_at > now();
--       rows dated in the future, which would refuse every change until that date. Expected 0.
--   select count(*) from term_rating;
--       the rows the new check reads once.
-- Read on gradebook-prod 2026-12-16 06:50 MST: emptied self-assessments 0; goals with no words 22; dated in the
-- future 0; term_rating rows 320. The fingerprint and catalog pre-checks returned no rows.
--
-- == Locks ==
-- Adding a nullable column, or one with a constant default, takes each table's lock for an instant and rewrites
-- nothing. The check on field_changed reads term_rating once. Two triggers are made on core_self_assessment. A 5 s
-- lock timeout: if a long save holds a table, the file stops with nothing changed and is run again.
--
-- == How to apply ==
-- Only on the owner's OK (CLAUDE.md rule 1). Tested on a throwaway PostgreSQL 17, ICU en-US and C
-- (local-test/sections/2026-12-16-newer-change-wins.md).
--   0. local-test/newer-change-wins-live-fingerprints.sql, read-only. Expected: no rows.
--   1. local-test/newer-change-wins-live-precheck.sql, read-only. Expected: no rows.
--   2. This whole file as one migration named newer_change_wins.
--   3. local-test/newer-change-wins-live-postcheck.sql. Every row ok.
--   4. migrations/baseline/ and docs/schema.generated.sql in this pull request are as live will be after the apply.
-- Then the app's change (FV_AGED_RPCS) may be released. The app sends p_made_ms_ago and, if a server answers that it
-- has no such function, sends that save again without it, so the app also works before this file and after its undo.
-- Undo: local-test/newer-change-wins-stop.sql is the fast stop (the six back as 2026121501 left them; nothing else
-- touched). local-test/newer-change-wins-undo.sql is the full removal.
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
            ('fv_private.term_rating_lists(uuid,jsonb)', '912ad835f768c744fae7d1723b25435d'),
            ('public.fv_owns_enrollment(uuid)', '728526648388367393162be706f7f9ea'),
            ('public._touch_course_sync_cursor_from_trigger()', '225aac90e5534c2826298d084e77991c'),
            ('student_submit.answer(text,uuid,uuid,jsonb,text)', '342ecc1d9858264f8f4b420b9934c38d')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- The two read functions, replaced in place: live's (first run) or this file's (a second run).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN lists
            ('public.list_course_core_self_assessments(uuid)', '395341fe366b06dc7268426062a304b8', 'eec32b902886d9d4dee7bc2c9d24c9f5'),
            ('public.list_course_goal_dates(uuid)', 'c79450f6c6f57ba2464fc883b4c3cf38', 'af59edd9aa8a4cba7d8f577e4060fe32')
            -- FINGERPRINTS-END
        ) as v(fn, before, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 not in (_f.before, _f.becomes) then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.before;
        end if;
    end loop;
    -- The six: 2026121501's (first run) or this file's (a second run), never both, never another of the name.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('upsert_goal', 'public.upsert_goal(uuid,uuid,text,uuid)', 'c4c2f407c50c816c0d6fd874ba6a3503', 'public.upsert_goal(uuid,uuid,text,uuid,bigint)', '8c759b287f497a5f2f9e9f8a5d0902a3'),
            ('upsert_reflection', 'public.upsert_reflection(uuid,uuid,text,integer,uuid)', 'c019fde1b7c57cee556427063bf1e031', 'public.upsert_reflection(uuid,uuid,text,integer,uuid,bigint)', '8502251a9dbc9e481890e663d4829497'),
            ('upsert_core_self_assessment', 'public.upsert_core_self_assessment(uuid,text,text,integer,text,text,uuid)', 'eb04b16bc2a1abe99bc67c8eda63d4c8', 'public.upsert_core_self_assessment(uuid,text,text,integer,text,text,uuid,bigint)', '2a528561e865d005792e34ed494a901f'),
            ('save_report_config', 'public.save_report_config(uuid,jsonb,text,uuid)', '64e06df136b44696455ff215eb8714bb', 'public.save_report_config(uuid,jsonb,text,uuid,bigint)', '27c2ef059301c165bdc9b76d9ee54978'),
            ('save_term_rating', 'public.save_term_rating(uuid,integer,jsonb,uuid)', '93c4268142993cc02faa11f6e74b2e70', 'public.save_term_rating(uuid,integer,jsonb,uuid,bigint)', '20b0f9f312c2465a6e143a220ba8fae4'),
            ('save_term_attendance', 'public.save_term_attendance(uuid,integer,integer,integer,uuid)', '30fce7ae2f0bcfb3d2ef0726e44f8924', 'public.save_term_attendance(uuid,integer,integer,integer,uuid,bigint)', '9cf45fbd4b7dbebde43c8f538c932781')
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
        -- A comment would go with the old signature; none of the six has one (no migration sets one).
        if obj_description(to_regprocedure(_f.old_sig), 'pg_proc') is not null then
            raise exception '% has a comment, which dropping it would lose. Nothing was changed.', _f.old_sig;
        end if;
        -- Who may run it now: a teacher and the service role only.
        select string_agg(w, ', ' order by w collate "C") into _got
          from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                  from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                 where p.oid = coalesce(to_regprocedure(_f.old_sig), to_regprocedure(_f.new_sig)) and a.grantee <> p.proowner) x;
        if _got is distinct from 'authenticated, service_role' then
            raise exception '% may be run by %, not authenticated, service_role as tested. Nothing was changed.', _f.name, coalesce(_got, 'its owner only');
        end if;
    end loop;
    -- The five tables are owned by the role running this (it alters them).
    for _f in
        select c.relname, c.relowner from pg_class c
         where c.relnamespace = 'public'::regnamespace
           and c.relname in ('goal', 'reflection', 'core_self_assessment', 'report_config', 'term_rating')
    loop
        if _f.relowner is distinct from _me then
            raise exception 'Run this as the owner of % (% is not). Nothing was changed.', _f.relname, current_user;
        end if;
    end loop;
    -- A marker table made by something else would be read as this file's.
    if to_regclass('public.fv_newer_wins_marker') is not null
       and (select relowner from pg_class where oid = to_regclass('public.fv_newer_wins_marker')) is distinct from _me then
        raise exception 'public.fv_newer_wins_marker exists and % does not own it. Nothing was changed.', current_user;
    end if;
end
$guard$;

-- == 2. The clock: a change's time is the server's clock less the age the device gives ==
create or replace function fv_private.change_time(p_made_ms_ago bigint)
 returns timestamptz
 language sql
 set search_path to 'pg_catalog', 'pg_temp'
as $function$
    -- No age, or a negative one: now. An age over 180 days counts as exactly 180 days: it is never turned into now.
    select clock_timestamp()
           - make_interval(secs => least(greatest(coalesce(p_made_ms_ago, 0), 0), 15552000000)::double precision / 1000);
$function$;
revoke all on function fv_private.change_time(bigint) from public, anon, authenticated, service_role;
grant execute on function fv_private.change_time(bigint) to authenticated, service_role;

-- == 3. When this file was first applied: one row, kept on a second run ==
create table if not exists public.fv_newer_wins_marker (
    name        text primary key,
    applied_at  timestamptz not null
);
alter table public.fv_newer_wins_marker enable row level security;
revoke all on table public.fv_newer_wins_marker from public, anon, authenticated, service_role;
insert into public.fv_newer_wins_marker (name, applied_at) values ('term_rating', now())
on conflict (name) do nothing;

create or replace function fv_private.newer_wins_since()
 returns timestamptz
 language sql
 stable
 security definer
 set search_path to 'pg_catalog', 'pg_temp'
as $function$
    -- Owner only by its table: no role can read the row but through this. It names no row of any teacher's.
    select applied_at from public.fv_newer_wins_marker where name = 'term_rating';
$function$;
revoke all on function fv_private.newer_wins_since() from public, anon, authenticated, service_role;
grant execute on function fv_private.newer_wins_since() to authenticated, service_role;

-- == 4. The columns: empty on every existing row, no table rewritten ==
alter table public.goal add column if not exists changed_at timestamptz;
alter table public.reflection add column if not exists changed_at timestamptz;
alter table public.core_self_assessment add column if not exists changed_at timestamptz;
alter table public.report_config add column if not exists changed_at timestamptz;
alter table public.term_rating add column if not exists field_changed jsonb not null default '{}'::jsonb;
do $check$
begin
    if not exists (select 1 from pg_constraint where conname = 'term_rating_field_changed_object'
                                                 and conrelid = 'public.term_rating'::regclass) then
        alter table public.term_rating
            add constraint term_rating_field_changed_object check (jsonb_typeof(field_changed) = 'object');
    end if;
end
$check$;

-- == 5. A student's own answer is a change made when it arrives; a self-assessment moves the class's version ==
create or replace function fv_private.core_self_changed_at()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'pg_temp'
as $function$
begin
    -- A writer that gives no time (the student's questionnaire answer, or any direct write) is stamped here. The
    -- teacher's function always gives its own, so its writes pass through as they are.
    if new.changed_at is null then
        new.changed_at := now();
    elsif tg_op = 'UPDATE' and new.changed_at is not distinct from old.changed_at
          and (new.level, new.body, new.goal) is distinct from (old.level, old.body, old.goal) then
        new.changed_at := now();
    end if;
    return new;
end;
$function$;
revoke all on function fv_private.core_self_changed_at() from public, anon, authenticated, service_role;

drop trigger if exists core_self_assessment_changed_at on public.core_self_assessment;
create trigger core_self_assessment_changed_at before insert or update on public.core_self_assessment
    for each row execute function fv_private.core_self_changed_at();
drop trigger if exists course_sync_cursor_core_self_assessment_student_records on public.core_self_assessment;
create trigger course_sync_cursor_core_self_assessment_student_records after insert or delete or update on public.core_self_assessment
    for each row execute function public._touch_course_sync_cursor_from_trigger('student-records', 'enrollment');

-- == 6. upsert_goal: A student's goal for one section of the learning map. ==
drop function if exists public.upsert_goal(uuid, uuid, text, uuid);
CREATE OR REPLACE FUNCTION public.upsert_goal(p_enrollment_id uuid, p_section_id uuid, p_body text, p_idempotency_key uuid DEFAULT NULL::uuid, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _cached jsonb; _at timestamptz;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'upsert_goal');
    if _cached is not null then
        return (_cached->>'id')::uuid;
    end if;
    _at := fv_private.change_time(p_made_ms_ago);
    insert into goal (enrollment_id, section_id, body, changed_at)
    values (p_enrollment_id, p_section_id, p_body, _at)
    on conflict (enrollment_id, section_id) do update
       set body = excluded.body, changed_at = excluded.changed_at, updated_at = now()
     where _at >= coalesce(goal.changed_at, goal.updated_at)
    returning id into _id;
    -- An older change than the one the row holds: nothing written, and the row's id is the answer.
    if _id is null then
        select id into _id from goal where enrollment_id = p_enrollment_id and section_id = p_section_id;
    end if;
    perform fv_idem_store(p_idempotency_key, 'upsert_goal', jsonb_build_object('id', _id));
    return _id;
end; $function$;
revoke all on function public.upsert_goal(uuid, uuid, text, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.upsert_goal(uuid, uuid, text, uuid, bigint) to authenticated, service_role;

-- == 7. upsert_reflection: A student's reflection on one section of the learning map. ==
drop function if exists public.upsert_reflection(uuid, uuid, text, integer, uuid);
CREATE OR REPLACE FUNCTION public.upsert_reflection(p_enrollment_id uuid, p_section_id uuid, p_body text, p_confidence integer DEFAULT NULL::integer, p_idempotency_key uuid DEFAULT NULL::uuid, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _cached jsonb; _at timestamptz;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'upsert_reflection');
    if _cached is not null then
        return (_cached->>'id')::uuid;
    end if;
    if p_confidence is not null and (p_confidence < 1 or p_confidence > 5) then
        raise exception 'confidence must be 1..5' using errcode = '22023';
    end if;
    _at := fv_private.change_time(p_made_ms_ago);
    insert into reflection (enrollment_id, section_id, body, confidence, changed_at)
    values (p_enrollment_id, p_section_id, p_body, p_confidence, _at)
    on conflict (enrollment_id, section_id) do update
       set body = excluded.body, confidence = excluded.confidence, changed_at = excluded.changed_at, updated_at = now()
     where _at >= coalesce(reflection.changed_at, reflection.updated_at)
    returning id into _id;
    -- An older change than the one the row holds: nothing written, and the row's id is the answer.
    if _id is null then
        select id into _id from reflection where enrollment_id = p_enrollment_id and section_id = p_section_id;
    end if;
    perform fv_idem_store(p_idempotency_key, 'upsert_reflection', jsonb_build_object('id', _id));
    return _id;
end; $function$;
revoke all on function public.upsert_reflection(uuid, uuid, text, integer, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.upsert_reflection(uuid, uuid, text, integer, uuid, bigint) to authenticated, service_role;

-- == 8. upsert_core_self_assessment: A student's Core Competency self-assessment. ==
drop function if exists public.upsert_core_self_assessment(uuid, text, text, integer, text, text, uuid);
CREATE OR REPLACE FUNCTION public.upsert_core_self_assessment(p_enrollment_id uuid, p_core_id text, p_term_key text, p_level integer, p_body text, p_goal text, p_idempotency_key uuid DEFAULT NULL::uuid, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _cached jsonb; _at timestamptz; _empty boolean;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'upsert_core_self_assessment');
    if _cached is not null then
        return (_cached->>'id')::uuid;
    end if;
    if p_level is not null and (p_level < 1 or p_level > 4) then
        raise exception 'level must be 1..4' using errcode = '22023';
    end if;
    -- Nothing left to keep: the row stays, emptied, with the time of this change, so an older edit arriving later
    -- cannot bring back what this one removed. It still answers null.
    _empty := p_level is null and coalesce(btrim(p_body), '') = '' and coalesce(btrim(p_goal), '') = '';
    -- Clearing a student who is not this teacher's (or is gone) found nothing to delete before, and writes nothing now.
    if _empty and not fv_owns_enrollment(p_enrollment_id) then
        perform fv_idem_store(p_idempotency_key, 'upsert_core_self_assessment', jsonb_build_object('id', null::uuid));
        return null;
    end if;
    -- The student's row first, as the student's own questionnaire answer takes it (student_submit.answer), so the two
    -- run one after the other: each writes this table and then moves the class's version.
    perform 1 from enrollment where id = p_enrollment_id for key share;
    _at := fv_private.change_time(p_made_ms_ago);
    insert into core_self_assessment (enrollment_id, core_id, term_key, level, body, goal, changed_at)
    values (p_enrollment_id, p_core_id, coalesce(p_term_key, ''), p_level,
            nullif(btrim(p_body), ''), nullif(btrim(p_goal), ''), _at)
    on conflict (enrollment_id, core_id, term_key) do update
       set level = excluded.level, body = excluded.body, goal = excluded.goal,
           changed_at = excluded.changed_at, updated_at = now()
     where _at >= coalesce(core_self_assessment.changed_at, core_self_assessment.updated_at)
    returning id into _id;
    if _empty then
        perform fv_idem_store(p_idempotency_key, 'upsert_core_self_assessment', jsonb_build_object('id', null::uuid));
        return null;
    end if;
    -- An older change than the one the row holds: nothing written, and the row's id is the answer.
    if _id is null then
        select id into _id from core_self_assessment
         where enrollment_id = p_enrollment_id and core_id = p_core_id and term_key = coalesce(p_term_key, '');
    end if;
    perform fv_idem_store(p_idempotency_key, 'upsert_core_self_assessment', jsonb_build_object('id', _id));
    return _id;
end; $function$;
revoke all on function public.upsert_core_self_assessment(uuid, text, text, integer, text, text, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.upsert_core_self_assessment(uuid, text, text, integer, text, text, uuid, bigint) to authenticated, service_role;

-- == 9. save_report_config: A class's Report Card layout. ==
drop function if exists public.save_report_config(uuid, jsonb, text, uuid);
CREATE OR REPLACE FUNCTION public.save_report_config(p_course_id uuid, p_blocks_config jsonb, p_preset text DEFAULT NULL::text, p_idempotency_key uuid DEFAULT NULL::uuid, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _preset text; _cached jsonb; _at timestamptz;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    _cached := fv_idem_check(p_idempotency_key, 'save_report_config');
    if _cached is not null then
        return;
    end if;

    _preset := coalesce(p_preset, 'custom');
    if _preset not in ('brief','standard','detailed','custom') then
        raise exception 'invalid preset %', _preset using errcode = '22023';
    end if;

    -- The whole layout settles as one: an older one than the row holds changes nothing.
    _at := fv_private.change_time(p_made_ms_ago);
    insert into report_config (course_id, preset, blocks_config, changed_at)
    values (p_course_id, _preset, p_blocks_config, _at)
    on conflict (course_id) do update
       set preset = excluded.preset,
           blocks_config = excluded.blocks_config,
           changed_at = excluded.changed_at,
           updated_at = now()
     where _at >= coalesce(report_config.changed_at, report_config.updated_at);

    perform fv_idem_store(p_idempotency_key, 'save_report_config', jsonb_build_object('course_id', p_course_id));
end; $function$;
revoke all on function public.save_report_config(uuid, jsonb, text, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.save_report_config(uuid, jsonb, text, uuid, bigint) to authenticated, service_role;

-- == 10. save_term_rating: A student's term rating (the Term Questionnaire and the report card's comment). ==
drop function if exists public.save_term_rating(uuid, integer, jsonb, uuid);
CREATE OR REPLACE FUNCTION public.save_term_rating(p_enrollment_id uuid, p_term integer, p_payload jsonb, p_idempotency_key uuid DEFAULT NULL::uuid, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _tr_id uuid; _old term_rating%rowtype;
    _new_nar text; _new_wh int; _new_pr int; _new_st text[];
    _new_habits jsonb; _new_approved timestamptz;
    _new_basis text; _new_deadline date; _new_meta jsonb;
    _kv record;
    _cached jsonb;
    _at timestamptz; _floor timestamptz; _held timestamptz;
    _p jsonb := p_payload; _set jsonb := '{}'::jsonb; _dropped boolean := false; _g record;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    _cached := fv_idem_check(p_idempotency_key, 'save_term_rating');
    if _cached is not null then
        return (_cached->>'id')::uuid;
    end if;

    if p_term < 1 or p_term > 6 then raise exception 'term must be 1..6' using errcode = '22023'; end if;

    if p_payload ? 'work_habits_rating' then
        _new_wh := nullif(p_payload->>'work_habits_rating','')::int;
        if _new_wh is not null and (_new_wh < 1 or _new_wh > 4) then
            raise exception 'work_habits_rating must be 1..4' using errcode = '22023';
        end if;
    end if;
    if p_payload ? 'participation_rating' then
        _new_pr := nullif(p_payload->>'participation_rating','')::int;
        if _new_pr is not null and (_new_pr < 1 or _new_pr > 4) then
            raise exception 'participation_rating must be 1..4' using errcode = '22023';
        end if;
    end if;
    if p_payload ? 'habits' then
        if jsonb_typeof(p_payload->'habits') is distinct from 'object' then
            raise exception 'habits must be an object' using errcode = '22023';
        end if;
        for _kv in select key as k, value as v from jsonb_each(p_payload->'habits') loop
            if _kv.k not in ('completes', 'ready', 'others', 'part', 'feedback', 'devices') then
                raise exception 'unknown habit %', _kv.k using errcode = '22023';
            end if;
            if jsonb_typeof(_kv.v) is distinct from 'number' or (_kv.v #>> '{}') !~ '^[1-5]$' then
                raise exception 'habit % must be 1..5', _kv.k using errcode = '22023';
            end if;
        end loop;
    end if;
    if p_payload ? 'approved' and jsonb_typeof(p_payload->'approved') is distinct from 'boolean' then
        raise exception 'approved must be true or false' using errcode = '22023';
    end if;
    if p_payload ? 'reporting_basis'
       and coalesce(p_payload->>'reporting_basis', '') not in ('grade', 'ie', 'language_goals', 'iep_goals') then
        raise exception 'reporting_basis must be grade, ie, language_goals or iep_goals' using errcode = '22023';
    end if;
    if p_payload ? 'ie_deadline' and jsonb_typeof(p_payload->'ie_deadline') <> 'null'
       and coalesce(p_payload->>'ie_deadline', '') !~ '^\d{4}-\d{2}-\d{2}$' then
        raise exception 'ie_deadline must be a date (YYYY-MM-DD) or null' using errcode = '22023';
    end if;
    if p_payload ? 'draft_meta' and jsonb_typeof(p_payload->'draft_meta') <> 'null' then
        if jsonb_typeof(p_payload->'draft_meta') <> 'object' then
            raise exception 'draft_meta must be an object or null' using errcode = '22023';
        end if;
        if octet_length((p_payload->'draft_meta')::text) > 65536 then
            raise exception 'draft_meta is over 64 KB' using errcode = '22023';
        end if;
        if coalesce(jsonb_typeof(p_payload->'draft_meta'->'sentences'), 'array') <> 'array'
           or coalesce(jsonb_typeof(p_payload->'draft_meta'->'slots'), 'object') <> 'object'
           or coalesce(jsonb_typeof(p_payload->'draft_meta'->'class_sentences'), 'object') <> 'object'
           or coalesce(jsonb_typeof(p_payload->'draft_meta'->'facts_hash'), 'string') <> 'string' then
            raise exception 'draft_meta: sentences must be an array, slots and class_sentences objects, facts_hash a string'
                using errcode = '22023';
        end if;
    end if;

    -- The newer change wins, group by group. Two saves of one rating run one after the other: one lock per student
    -- and term (a first save has no row to lock yet), then the row itself.
    _at := fv_private.change_time(p_made_ms_ago);
    perform pg_advisory_xact_lock(hashtext('term_rating:' || p_enrollment_id::text), p_term);
    select * into _old from term_rating where enrollment_id = p_enrollment_id and term = p_term for update;
    -- A group with no time of its own is no newer than the row's floor: when the row was last written before this file
    -- (least(updated_at, newer_wins_since())). The first write after the file keeps it in field_changed._floor, since
    -- that write moves updated_at. A rating with no row yet holds nothing: everything in its first save applies.
    _floor := case when _old.id is null then null
                   else coalesce((_old.field_changed->>'_floor')::timestamptz,
                                 least(_old.updated_at, fv_private.newer_wins_since())) end;
    for _g in
        select * from (values
            ('comment', array['narrative_html', 'approved', 'draft_meta']),
            ('basis', array['reporting_basis', 'ie_deadline']),
            ('habits', array['habits']),
            ('work_habits_rating', array['work_habits_rating']),
            ('participation_rating', array['participation_rating']),
            ('social_traits', array['social_traits']),
            ('dimensions', array['dimensions']),
            ('strength_tags', array['strength_tags']),
            ('growth_tags', array['growth_tags']),
            ('mention_assessments', array['mention_assessments']),
            ('mention_observations', array['mention_observations'])
        ) as v(name, keys)
    loop
        if not (_p ?| _g.keys) then continue; end if;
        _held := coalesce((_old.field_changed->>_g.name)::timestamptz, _floor);
        if _held is not null and _at < _held then
            _p := _p - _g.keys;
            _dropped := true;
        else
            _set := _set || jsonb_build_object(_g.name, to_char(_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
        end if;
    end loop;
    -- Every group it carried was older than the one held: nothing is written, and the row's id is the answer.
    if _dropped and _set = '{}'::jsonb then
        perform fv_idem_store(p_idempotency_key, 'save_term_rating', jsonb_build_object('id', _old.id));
        return _old.id;
    end if;

    if _old.id is not null and not (_old.field_changed ? '_floor') then
        _set := _set || jsonb_build_object('_floor', to_char(_floor at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
    end if;

    _new_nar := case when _p ? 'narrative_html' then _p->>'narrative_html' else _old.narrative_html end;
    _new_wh  := case when _p ? 'work_habits_rating'
                    then nullif(_p->>'work_habits_rating','')::int else _old.work_habits_rating end;
    _new_pr  := case when _p ? 'participation_rating'
                    then nullif(_p->>'participation_rating','')::int else _old.participation_rating end;
    if _p ? 'social_traits' and jsonb_typeof(_p->'social_traits') = 'array' then
        select array_agg(v #>> '{}') into _new_st from jsonb_array_elements(_p->'social_traits') v;
        _new_st := coalesce(_new_st, '{}');
    else
        _new_st := coalesce(_old.social_traits, '{}');
    end if;
    _new_habits := case when _p ? 'habits' then _p->'habits' else coalesce(_old.habits, '{}'::jsonb) end;
    _new_approved := case
        when _p ? 'approved' and (_p->>'approved')::boolean then
            case when _new_nar is distinct from _old.narrative_html then now()
                 else coalesce(_old.approved_at, now()) end
        when _p ? 'approved' then null
        when _new_nar is distinct from _old.narrative_html then null
        else _old.approved_at
    end;
    _new_basis := case when _p ? 'reporting_basis' then _p->>'reporting_basis'
                       else coalesce(_old.reporting_basis, 'grade') end;
    _new_deadline := case when _p ? 'ie_deadline' then (_p->>'ie_deadline')::date
                          else _old.ie_deadline end;
    _new_meta := case when _p ? 'draft_meta' then nullif(_p->'draft_meta', 'null'::jsonb)
                      else _old.draft_meta end;
    if _new_basis = 'ie' and _new_deadline is null then
        raise exception 'an IE needs a deadline (ie_deadline)' using errcode = '22023';
    end if;

    insert into term_rating (enrollment_id, term, narrative_html,
                             work_habits_rating, participation_rating, social_traits,
                             habits, approved_at, reporting_basis, ie_deadline, draft_meta, field_changed)
    values (p_enrollment_id, p_term, _new_nar, _new_wh, _new_pr, _new_st, _new_habits, _new_approved,
            _new_basis, _new_deadline, _new_meta, _set)
    on conflict (enrollment_id, term) do update
       set narrative_html       = excluded.narrative_html,
           work_habits_rating   = excluded.work_habits_rating,
           participation_rating = excluded.participation_rating,
           social_traits        = excluded.social_traits,
           habits               = excluded.habits,
           approved_at          = excluded.approved_at,
           reporting_basis      = excluded.reporting_basis,
           ie_deadline          = excluded.ie_deadline,
           draft_meta           = excluded.draft_meta,
           field_changed        = term_rating.field_changed || excluded.field_changed,
           updated_at           = now()
    returning id into _tr_id;

    perform fv_private.term_rating_lists(_tr_id, _p);

    perform fv_idem_store(p_idempotency_key, 'save_term_rating', jsonb_build_object('id', _tr_id));
    return _tr_id;
end; $function$;
revoke all on function public.save_term_rating(uuid, integer, jsonb, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.save_term_rating(uuid, integer, jsonb, uuid, bigint) to authenticated, service_role;

-- == 11. save_term_attendance: A student's absences and lates for one term. ==
drop function if exists public.save_term_attendance(uuid, integer, integer, integer, uuid);
CREATE OR REPLACE FUNCTION public.save_term_attendance(p_enrollment_id uuid, p_term integer, p_absences integer, p_lates integer, p_idempotency_key uuid DEFAULT NULL::uuid, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _tr_id uuid; _cached jsonb; _old term_rating%rowtype; _at timestamptz; _held timestamptz;
        _floor timestamptz; _set jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'save_term_attendance');
    if _cached is not null then
        return (_cached->>'id')::uuid;
    end if;
    if p_term < 1 or p_term > 6 then raise exception 'term must be 1..6' using errcode = '22023'; end if;
    if (p_absences is not null and p_absences < 0) or (p_lates is not null and p_lates < 0) then
        raise exception 'attendance totals cannot be negative' using errcode = '22023';
    end if;

    -- The two totals are one group of the rating (attendance): the newer pair wins. The same lock, then the row, as
    -- save_term_rating takes them.
    _at := fv_private.change_time(p_made_ms_ago);
    perform pg_advisory_xact_lock(hashtext('term_rating:' || p_enrollment_id::text), p_term);
    select * into _old from term_rating where enrollment_id = p_enrollment_id and term = p_term for update;
    -- The row's floor, as save_term_rating reads and keeps it (field_changed._floor).
    _floor := case when _old.id is null then null
                   else coalesce((_old.field_changed->>'_floor')::timestamptz,
                                 least(_old.updated_at, fv_private.newer_wins_since())) end;
    _held := coalesce((_old.field_changed->>'attendance')::timestamptz, _floor);
    if _held is not null and _at < _held then
        perform fv_idem_store(p_idempotency_key, 'save_term_attendance', jsonb_build_object('id', _old.id));
        return _old.id;
    end if;

    _set := jsonb_build_object('attendance', to_char(_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
    if _old.id is not null and not (_old.field_changed ? '_floor') then
        _set := _set || jsonb_build_object('_floor', to_char(_floor at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
    end if;
    insert into term_rating (enrollment_id, term, absences, lates, field_changed)
    values (p_enrollment_id, p_term, p_absences, p_lates, _set)
    on conflict (enrollment_id, term) do update
       set absences = excluded.absences, lates = excluded.lates,
           field_changed = term_rating.field_changed || excluded.field_changed, updated_at = now()
    returning id into _tr_id;

    perform fv_idem_store(p_idempotency_key, 'save_term_attendance', jsonb_build_object('id', _tr_id));
    return _tr_id;
end; $function$;
revoke all on function public.save_term_attendance(uuid, integer, integer, integer, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.save_term_attendance(uuid, integer, integer, integer, uuid, bigint) to authenticated, service_role;

-- == 12. The two reads: emptied rows left out, and the date is the change's ==
CREATE OR REPLACE FUNCTION public.list_course_core_self_assessments(p_course_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_object_agg(x.enrollment_id::text, x.terms), '{}'::jsonb)
    from (
      select t.enrollment_id, jsonb_object_agg(t.term_key, t.cores) as terms
        from (
          select c.enrollment_id, c.term_key,
                 jsonb_object_agg(c.core_id, jsonb_build_object(
                   'level', c.level, 'text', c.body, 'goal', c.goal,
                   'date', coalesce(c.changed_at, c.updated_at))) as cores
            from core_self_assessment c
            join enrollment e on e.id = c.enrollment_id
           where e.course_id = p_course_id
             and not (c.level is null and c.body is null and c.goal is null)
           group by c.enrollment_id, c.term_key
        ) t
       group by t.enrollment_id
    ) x;
$function$;

CREATE OR REPLACE FUNCTION public.list_course_goal_dates(p_course_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_object_agg(x.enrollment_id::text, x.dates), '{}'::jsonb)
    from (
      select g.enrollment_id,
             jsonb_object_agg(g.section_id::text, coalesce(g.changed_at, g.updated_at)) as dates
        from goal g
        join enrollment e on e.id = g.enrollment_id
       where e.course_id = p_course_id
         and btrim(g.body) <> ''
       group by g.enrollment_id
    ) x;
$function$;

-- == 13. The last check: everything as written ==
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
            ('public.upsert_goal(uuid,uuid,text,uuid,bigint)', '8c759b287f497a5f2f9e9f8a5d0902a3', 'public.upsert_goal(uuid,uuid,text,uuid)', 'authenticated, service_role'),
            ('public.upsert_reflection(uuid,uuid,text,integer,uuid,bigint)', '8502251a9dbc9e481890e663d4829497', 'public.upsert_reflection(uuid,uuid,text,integer,uuid)', 'authenticated, service_role'),
            ('public.upsert_core_self_assessment(uuid,text,text,integer,text,text,uuid,bigint)', '2a528561e865d005792e34ed494a901f', 'public.upsert_core_self_assessment(uuid,text,text,integer,text,text,uuid)', 'authenticated, service_role'),
            ('public.save_report_config(uuid,jsonb,text,uuid,bigint)', '27c2ef059301c165bdc9b76d9ee54978', 'public.save_report_config(uuid,jsonb,text,uuid)', 'authenticated, service_role'),
            ('public.save_term_rating(uuid,integer,jsonb,uuid,bigint)', '20b0f9f312c2465a6e143a220ba8fae4', 'public.save_term_rating(uuid,integer,jsonb,uuid)', 'authenticated, service_role'),
            ('public.save_term_attendance(uuid,integer,integer,integer,uuid,bigint)', '9cf45fbd4b7dbebde43c8f538c932781', 'public.save_term_attendance(uuid,integer,integer,integer,uuid)', 'authenticated, service_role'),
            ('public.list_course_core_self_assessments(uuid)', 'eec32b902886d9d4dee7bc2c9d24c9f5', '', 'authenticated, service_role'),
            ('public.list_course_goal_dates(uuid)', 'af59edd9aa8a4cba7d8f577e4060fe32', '', 'authenticated, service_role'),
            ('fv_private.change_time(bigint)', 'a14aab459d4d7b19ee6eb5b4ba0d8db2', '', 'authenticated, service_role'),
            ('fv_private.newer_wins_since()', '09ecb1d0ec3c788bf2003344ba626e87', '', 'authenticated, service_role'),
            ('fv_private.core_self_changed_at()', '1c8d9f21695d93e5d62e93b917597da8', '', '')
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
    if (select count(*) from public.fv_newer_wins_marker where name = 'term_rating') <> 1 then
        _bad := _bad || 'the marker row is missing'::text;
    end if;
    if exists (select 1 from information_schema.role_table_grants
                where table_schema = 'public' and table_name = 'fv_newer_wins_marker'
                  and grantee in ('PUBLIC', 'anon', 'authenticated', 'service_role')) then
        _bad := _bad || 'a client role holds a grant on fv_newer_wins_marker'::text;
    end if;
    if (select count(*) from pg_attribute
         where attnum > 0 and not attisdropped
           and (attrelid, attname) in (('public.goal'::regclass, 'changed_at'), ('public.reflection'::regclass, 'changed_at'),
                                       ('public.core_self_assessment'::regclass, 'changed_at'),
                                       ('public.report_config'::regclass, 'changed_at'),
                                       ('public.term_rating'::regclass, 'field_changed'))) <> 5 then
        _bad := _bad || 'a new column is missing'::text;
    end if;
    if (select count(*) from pg_trigger where tgrelid = 'public.core_self_assessment'::regclass and not tgisinternal
           and tgname in ('core_self_assessment_changed_at', 'course_sync_cursor_core_self_assessment_student_records')) <> 2 then
        _bad := _bad || 'a trigger on core_self_assessment is missing'::text;
    end if;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

-- PostgREST reads the new argument at once, not at its next schema reload.
notify pgrst, 'reload schema';

commit;
