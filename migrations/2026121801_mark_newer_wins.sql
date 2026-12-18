-- 2026121801_mark_newer_wins.sql: a mark keeps the newer change, whichever device reaches the server last
-- (2026-12-18). Colin, Dec 18: "Build it", after a review found an older offline mark overwriting a newer one.
-- It brings marks under the rule 2026121601 set for goals, comments and settings (Colin, Dec 15 and 16: a laptop
-- edited offline at 9, the school PC at 10, the laptop back online at 11 keeps the 10 o'clock change).
--
-- THIS FILE REWRITES NO EXISTING ROW AND CHANGES NO GRADE. It adds one empty table, one marker row and five small
-- helpers, and replaces nine mark saves with the same functions and one more check. A save older than the mark it would replace
-- now changes nothing.
--
-- == What broke, and why this file ==
-- The mark saves settle by arrival: the last to reach the server wins. A teacher marks offline on a laptop, corrects
-- the mark on a phone, then opens the laptop: the laptop sends its older mark and it replaces the newer one, with no
-- sign. The same holds for a status (Missing, Excused, Late), the Overall Comment, a rubric criterion with its
-- comments, a competency's level and a rubric check box. And a mark cleared on one device came back when another
-- device sent an older edit of it.
--
-- == What it changes ==
-- 1. public.mark_change (enrollment_id, assessment_id, part, changed_at): when each part of one student's mark on one
--    piece was last changed, by the server's clock less the age the device gave (fv_private.change_time). The parts:
--      value       the score's level or points, its + or -, and its own total (upsert_score)
--      status      Missing, Excused or Late (set_score_status)
--      comment     the Overall Comment (save_score_comment)
--      crit:<id>   one rubric criterion: its level, + or -, comment, Went Beyond and own line (upsert_rubric_score)
--      tag:<id>    one competency's level and comment (upsert_tag_score)
--      check:<id>  one rubric check box (set_rubric_check)
--      marks       the time of a Clear of the cell (clear_score): every value, crit and tag no newer than it is gone
--      all         the time of a Clear Row or Clear Column: every part but the check boxes no newer than it is gone
--    A row is kept when the mark is cleared, so an older edit cannot bring back what a newer change removed. Row
--    security on: the class's teacher only (fv_owns_score_cell, as score has it). No row is made for what exists now.
-- 2. fv_private.mark_held(e, a, part, row_at): when the part was last changed. Its own time, or, for a part never
--    saved since this file, the time its row was last written (row_at, the row's updated_at; a check box's
--    created_at) but no later than this file's apply (7); and never earlier than a Clear that covers it. Null when
--    nothing is known: nothing to be older than.
-- 3. fv_private.mark_stamp(e, a, part, at): keeps a part's time, never moving it back; nothing for a mark that is not
--    the caller's own, so a save given another teacher's ids does with them exactly what it did before.
-- 4. fv_private.mark_freeze_score(e, a, row_at): the score row holds three parts (value, status, comment) under one
--    updated_at. Before a save changes one of them, each of the three with no time of its own is given the row's
--    time mark_held gives it, so the save that moves updated_at does not make the other two look newer than they are.
-- 5. upsert_score, upsert_tag_score, upsert_rubric_score, clear_score, set_score_status, save_score_comment and
--    set_rubric_check gain p_made_ms_ago bigint default null, as last. Each works out _at = change_time(p_made_ms_ago)
--    and, under the lock it already takes (fv_private.mark_lock_first), saves only when _at is the same as or later
--    than mark_held for its part. An older save changes nothing and is not an error: it answers as if it had saved
--    (the row's id, or null with no row; set_rubric_check whether the box is ticked). A save that writes keeps _at.
--    No age (null, what the released app sends) is now: exactly today's behaviour for a save that arrives at once.
--    clear_score clears only the parts no newer than it, and keeps its time as `marks`.
--    save_score_comment now takes the same lock first as every other mark save (2026121101); it took none.
-- 6. clear_row_scores and clear_column_scores take p_made_ms_ago too (fv_private.mark_clear_all): of each cell, they
--    clear only the parts no newer than them, and keep their time as `all`, so an older mark sent later stays cleared
--    and a newer one made before they arrive stays.
-- 7. fv_private.mark_rule_since(): when this file was applied (a row 'marks' in fv_newer_wins_marker, 2026121601).
--    A part with no time of its own counts as changed then at the latest: since then, a save of it keeps one.
-- Each old signature of the nine is dropped in the same transaction: PostgREST finds a function by its argument
-- names, and the released app's calls, which name no age, find the new one by its default.
--
-- == What it does to existing rows ==
-- Nothing. mark_change starts empty, and fv_newer_wins_marker gains the row 'marks'. Until a part is saved again, its
-- time is its row's updated_at.
--
-- == What applying it accepts ==
-- With the released app: nothing changes that a teacher sees. Its saves send no age, so each counts as made when it
-- arrives, and the newest arrival wins as today. Once the new app is released, a mark saved offline counts as made
-- when it was made: where two devices changed one mark, the newer change is kept and the older is not saved. The
-- device that sent the older one shows the newer mark at its next refresh from the server. Change history keeps only
-- what was saved. Not covered: the Note for the Report (save_score_report_note), restoring a backup
-- (import_json_restore) and a rubric change moving marks (move_rubric_scores) save as before; their writes give a mark
-- no time of its own, so an older change sent after one of them can still be saved. No student role touches marks: fv_student_submit and fv_teacher_cards gain nothing.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; the functions it relies on are live's (md5 of
-- pg_get_functiondef); each function it replaces is live's (first run) or this file's (second run), with no other of
-- its name; mark_change is not there or is owned by the running role, which also owns score. Its last step checks that
-- everything came out as written, grants included.
--
-- == What it does not depend on ==
-- Collation, locale: nothing is sorted or compared as text but md5s (collate "C") and the part names, compared for
-- equality. Time zone: only timestamptz is compared. Version: the guard stops on anything but 17. Search path: the
-- file sets its own and every function keeps its own. The applying role: ownership is checked, and the grants are set
-- from nothing. No non-ASCII character, no backslash.
--
-- == Read on live before the apply (local-test/mark-newer-wins-live-counts.sql, read-only) ==
--   mark rows dated in the future    expected 0: such a row would refuse every change until its date passes.
--
-- == Locks ==
-- Making a table with foreign keys to enrollment and assessment takes a brief lock on each; replacing a function
-- waits for saves running it. A 5 s lock timeout: if a long save holds one, the file stops with nothing changed and
-- is run again.
--
-- == How to apply ==
-- Tested on a throwaway PostgreSQL 17, ICU en-US (local-test/sections/2026-12-18-mark-newer-wins.md).
--   0. local-test/mark-newer-wins-live-fingerprints.sql, read-only. Expected: no rows.
--   1. local-test/mark-newer-wins-live-counts.sql, read-only. Expected: 0.
--   2. This whole file as one migration named mark_newer_wins.
--   3. local-test/mark-newer-wins-live-postcheck.sql. Every row ok.
--   4. migrations/baseline/ and docs/schema.generated.sql in this pull request are as live will be after the apply.
-- APPLY IT BEFORE THE APP'S CHANGE IS RELEASED: the new app names p_made_ms_ago, which only this file gives.
-- Undo: local-test/mark-newer-wins-undo.sql puts back the nine functions as they were and drops the helpers and the
-- table (times only; no mark). Only while the released app does not send the age.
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
    _new  text;
    _me   oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    -- Relied on, as live has them.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relies
            ('fv_private.change_time(bigint)', 'a14aab459d4d7b19ee6eb5b4ba0d8db2'),
            ('fv_private.mark_lock_first(uuid,uuid,uuid)', 'e6ec74c7b22f6c638f024c8fbc0cb939'),
            ('fv_private.class_lock_first(uuid[])', 'ac10eb85706365f9223de9e38ca212ec'),
            ('public.fv_owns_score_cell(uuid,uuid)', 'af9e8c17c46771a9d5b8e1fd52c9e8d2')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- Replaced: live's (the old signature, first run) or this file's (the new one, a second run), never both, and no
    -- other function of the name.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('upsert_score', 'public.upsert_score(uuid,uuid,numeric,smallint,numeric)', 'c5d60f5578e24438ff3f1b96ebdc7421', 'public.upsert_score(uuid,uuid,numeric,smallint,numeric,bigint)', 'cc11636e91476d4a717d09074f5ab17a'),
            ('upsert_tag_score', 'public.upsert_tag_score(uuid,uuid,uuid,integer,smallint,text)', '77934e0ac739b95a4fb7beba156aa0a8', 'public.upsert_tag_score(uuid,uuid,uuid,integer,smallint,text,bigint)', 'b5a546ebf6f22106fa02ccaaa45e3d48'),
            ('upsert_rubric_score', 'public.upsert_rubric_score(uuid,uuid,uuid,integer,smallint,text,text,text)', '5d4d5352bf7ce3900d0a9d73ab741e07', 'public.upsert_rubric_score(uuid,uuid,uuid,integer,smallint,text,text,text,bigint)', '9c43fba8c0e60c07b6ed4279e7d7793b'),
            ('clear_score', 'public.clear_score(uuid,uuid)', '240259c561c43e6f40d4f114f3d1b707', 'public.clear_score(uuid,uuid,bigint)', '7958d48626719fa774658703fdf2c29c'),
            ('set_score_status', 'public.set_score_status(uuid,uuid,text)', '622c9b837b7488eec7dc432d3b6bbd38', 'public.set_score_status(uuid,uuid,text,bigint)', '70ecdf18ac146752cb307dbf50e835d0'),
            ('save_score_comment', 'public.save_score_comment(uuid,uuid,text)', '26a6f288a2594c54c7e94f4a8b5b5c21', 'public.save_score_comment(uuid,uuid,text,bigint)', 'b9359354eeb617c70f1b36cfbaee1ca0'),
            ('set_rubric_check', 'public.set_rubric_check(uuid,uuid,uuid,boolean)', '01e587ee4a729550f753f0cc4406ba49', 'public.set_rubric_check(uuid,uuid,uuid,boolean,bigint)', '57b63bb0955149c71228428f59dc4646'),
            ('clear_row_scores', 'public.clear_row_scores(uuid,uuid)', '3d6b515718937edebaa81b2a4c368e52', 'public.clear_row_scores(uuid,uuid,bigint)', '9580d353fcc2d2d66db56c30c2339b19'),
            ('clear_column_scores', 'public.clear_column_scores(uuid)', '69002c81b7888cf2eab3dce2dc70b78c', 'public.clear_column_scores(uuid,bigint)', '20966bdaeb78ba67f17f96d2169d7fde')
            -- FINGERPRINTS-END
        ) as v(name, was, md5, fn, becomes)
    loop
        _md5 := md5(pg_get_functiondef(to_regprocedure(_f.was)));
        _new := md5(pg_get_functiondef(to_regprocedure(_f.fn)));
        if (select count(*) from pg_proc where proname = _f.name and pronamespace = 'public'::regnamespace) <> 1 then
            raise exception 'public.% is not one function. Nothing was changed.', _f.name;
        end if;
        if _f.was = _f.fn then
            if _md5 is distinct from _f.md5 and _md5 is distinct from _f.becomes then
                raise exception '% is neither live''s nor this file''s (found %). Nothing was changed.', _f.was, coalesce(_md5, 'absent');
            end if;
        elsif not ((_md5 = _f.md5 and _new is null) or (_md5 is null and _new = _f.becomes)) then
            raise exception '% is not as tested (found %, or % as %). Nothing was changed.', _f.name, coalesce(_md5, 'absent'), _f.fn, coalesce(_new, 'absent');
        end if;
        if (select proowner from pg_proc where proname = _f.name and pronamespace = 'public'::regnamespace) is distinct from _me then
            raise exception 'Run this as the owner of public.% (% is not). Nothing was changed.', _f.name, current_user;
        end if;
    end loop;
    -- The helpers: not there (first run) or this file's (a second run).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN makes
            ('fv_private.mark_held(uuid,uuid,text,timestamp with time zone)', '2220dfa67c563c29ba38084630a58614'),
            ('fv_private.mark_stamp(uuid,uuid,text,timestamp with time zone)', 'ac260e58d3ce04707edafbad9cfd2e0a'),
            ('fv_private.mark_freeze_score(uuid,uuid,timestamp with time zone)', 'b010f583a279d120027cd08fda77e9be'),
            ('fv_private.mark_rule_since()', '351ddcda6cebafeafc0bed3d359629fe'),
            ('fv_private.mark_clear_all(uuid[],uuid[],timestamp with time zone)', '8346174c78c1873c7fb4fa7a365df052')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := md5(pg_get_functiondef(to_regprocedure(_f.fn)));
        if _md5 is not null and _md5 <> _f.becomes then
            raise exception '% already exists, and is not as this file leaves it (found %): something else made it. Nothing was changed.', _f.fn, _md5;
        end if;
    end loop;
    if (select relowner from pg_class where oid = to_regclass('public.score')) is distinct from _me then
        raise exception 'Run this as the owner of score (% is not). Nothing was changed.', current_user;
    end if;
    if (select relowner from pg_class where oid = to_regclass('public.fv_newer_wins_marker')) is distinct from _me then
        raise exception 'public.fv_newer_wins_marker (2026121601) is missing or % does not own it. Nothing was changed.', current_user;
    end if;
    if to_regclass('public.mark_change') is not null
       and (select relowner from pg_class where oid = to_regclass('public.mark_change')) is distinct from _me then
        raise exception 'public.mark_change exists and % does not own it. Nothing was changed.', current_user;
    end if;
end
$guard$;

-- == 2. When each part of a mark was last changed, kept when the mark is cleared ==
create table if not exists public.mark_change (
    enrollment_id uuid        not null references public.enrollment(id) on delete cascade,
    assessment_id uuid        not null references public.assessment(id) on delete cascade,
    part          text        not null,
    changed_at    timestamptz not null,
    primary key (enrollment_id, assessment_id, part),
    constraint mark_change_part check (part in ('value', 'status', 'comment', 'marks', 'all')
                                       or part ~ '^(crit|tag|check):[0-9a-f-]{36}$')
);
create index if not exists mark_change_assessment_idx on public.mark_change (assessment_id);
alter table public.mark_change enable row level security;
drop policy if exists mark_change_same_class on public.mark_change;
create policy mark_change_same_class on public.mark_change as permissive for all to public
    using (public.fv_owns_score_cell(enrollment_id, assessment_id))
    with check (public.fv_owns_score_cell(enrollment_id, assessment_id));
revoke all on table public.mark_change from public, anon, authenticated, service_role;
grant select, insert, update on table public.mark_change to authenticated;

-- When this rule started (2026121601 keeps one row per rule; a second run does not move it).
insert into public.fv_newer_wins_marker (name, applied_at) values ('marks', now())
on conflict (name) do nothing;

CREATE OR REPLACE FUNCTION fv_private.mark_rule_since()
 RETURNS timestamp with time zone
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
    -- Owner only by its table: no role can read the row but through this. It names no row of any teacher's.
    select applied_at from public.fv_newer_wins_marker where name = 'marks';
$function$;
revoke all on function fv_private.mark_rule_since() from public, anon, authenticated, service_role;
grant execute on function fv_private.mark_rule_since() to authenticated, service_role;

-- == 3. The helpers ==
CREATE OR REPLACE FUNCTION fv_private.mark_held(p_enrollment_id uuid, p_assessment_id uuid, p_part text, p_row_at timestamp with time zone)
 RETURNS timestamp with time zone
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
    -- The part's own time, else its row's, but never later than this rule's start: a part with no time of its own
    -- was last changed before it (a save since would have kept one), or never (a row made by a save of another part).
    -- Never earlier than a Clear that covers it (the check boxes have none).
    -- Row security keeps it to the caller's own marks.
    select greatest(
        coalesce((select m.changed_at from public.mark_change m
                   where m.enrollment_id = p_enrollment_id and m.assessment_id = p_assessment_id and m.part = p_part),
                 least(p_row_at, fv_private.mark_rule_since())),
        (select max(m.changed_at) from public.mark_change m
          where m.enrollment_id = p_enrollment_id and m.assessment_id = p_assessment_id
            and (m.part = 'all' and p_part not like 'check:%'
                 or m.part = 'marks' and (p_part = 'value' or p_part like 'crit:%' or p_part like 'tag:%'))));
$function$;
revoke all on function fv_private.mark_held(uuid, uuid, text, timestamptz) from public, anon, authenticated, service_role;
grant execute on function fv_private.mark_held(uuid, uuid, text, timestamptz) to authenticated, service_role;

CREATE OR REPLACE FUNCTION fv_private.mark_stamp(p_enrollment_id uuid, p_assessment_id uuid, p_part text, p_at timestamp with time zone)
 RETURNS void
 LANGUAGE sql
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
    -- Nothing for a mark that is not the caller's own: the save that called this does with it what it did before.
    insert into public.mark_change (enrollment_id, assessment_id, part, changed_at)
    select p_enrollment_id, p_assessment_id, p_part, p_at
     where public.fv_owns_score_cell(p_enrollment_id, p_assessment_id)
    on conflict (enrollment_id, assessment_id, part)
    do update set changed_at = greatest(public.mark_change.changed_at, excluded.changed_at);
$function$;
revoke all on function fv_private.mark_stamp(uuid, uuid, text, timestamptz) from public, anon, authenticated, service_role;
grant execute on function fv_private.mark_stamp(uuid, uuid, text, timestamptz) to authenticated, service_role;

CREATE OR REPLACE FUNCTION fv_private.mark_freeze_score(p_enrollment_id uuid, p_assessment_id uuid, p_row_at timestamp with time zone)
 RETURNS void
 LANGUAGE sql
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
    -- The score row's three parts with no time of their own keep the one mark_held gives them, before a save moves
    -- the row's updated_at.
    insert into public.mark_change (enrollment_id, assessment_id, part, changed_at)
    select p_enrollment_id, p_assessment_id, p.part, least(p_row_at, fv_private.mark_rule_since())
      from unnest(array['value', 'status', 'comment']) as p(part)
     where p_row_at is not null
    on conflict (enrollment_id, assessment_id, part) do nothing;
$function$;
revoke all on function fv_private.mark_freeze_score(uuid, uuid, timestamptz) from public, anon, authenticated, service_role;
grant execute on function fv_private.mark_freeze_score(uuid, uuid, timestamptz) to authenticated, service_role;

-- == 4. The seven saves of one cell: the newer change wins ==
drop function if exists public.upsert_score(uuid, uuid, numeric, smallint, numeric);
CREATE OR REPLACE FUNCTION public.upsert_score(p_enrollment_id uuid, p_assessment_id uuid, p_value numeric, p_modifier smallint DEFAULT NULL::smallint, p_out_of numeric DEFAULT NULL::numeric, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _id uuid; _old_v numeric; _old_m smallint; _old_o numeric; _row_at timestamptz;
    _m smallint := coalesce(p_modifier, 0);
    _o numeric;
    _at timestamptz;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The piece, the student, then the class, before any score row: the one order every writer of marks
    -- follows (2026121101). Locks nothing for anything that is not this teacher's own.
    perform fv_private.mark_lock_first(p_enrollment_id, p_assessment_id);
    -- The change's time is read once the lock is held, so saves that waited on one another keep their order.
    _at := fv_private.change_time(p_made_ms_ago);
    if p_out_of is not null and not (p_out_of >= 0 and p_out_of <= 100000) then
        raise exception 'bad_out_of' using errcode = '22023',
            detail = 'A score''s own total is more than 0 and at most 100000; 0 clears it; null keeps the one the score has.';
    end if;

    select id, value, modifier, out_of, updated_at into _id, _old_v, _old_m, _old_o, _row_at
      from score where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id
       for update;
    -- The newer change wins (2026121801): one older than the mark held changes nothing.
    if fv_private.mark_held(p_enrollment_id, p_assessment_id, 'value', _row_at) > _at then
        return _id;
    end if;
    perform fv_private.mark_freeze_score(p_enrollment_id, p_assessment_id, _row_at);

    if _id is null then
        -- A new row: its total is the one given (0 and a cleared score have none).
        _o := case when p_value is null or p_out_of = 0 then null else p_out_of end;
        insert into score (enrollment_id, assessment_id, value, modifier, out_of)
        values (p_enrollment_id, p_assessment_id, p_value, _m, _o)
        on conflict (enrollment_id, assessment_id) do nothing
        returning id into _id;
        if _id is not null then
            perform fv_private.mark_stamp(p_enrollment_id, p_assessment_id, 'value', _at);
            return _id;
        end if;
        select id, value, modifier, out_of into _id, _old_v, _old_m, _old_o
          from score where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id
           for update;
    end if;

    -- Null keeps the row's total; 0 and a cleared score clear it; a number sets it.
    _o := case when p_value is null or p_out_of = 0 then null when p_out_of is null then _old_o else p_out_of end;

    if _old_v is distinct from p_value or _old_m is distinct from _m or _old_o is distinct from _o then
        update score set value = p_value, modifier = _m, out_of = _o, scored_at = now(), updated_at = now()
         where id = _id;
    end if;
    perform fv_private.mark_stamp(p_enrollment_id, p_assessment_id, 'value', _at);
    return _id;
end; $function$;
revoke all on function public.upsert_score(uuid, uuid, numeric, smallint, numeric, bigint) from public, anon, authenticated, service_role;
grant execute on function public.upsert_score(uuid, uuid, numeric, smallint, numeric, bigint) to authenticated, service_role;

drop function if exists public.upsert_tag_score(uuid, uuid, uuid, integer, smallint, text);
CREATE OR REPLACE FUNCTION public.upsert_tag_score(p_enrollment_id uuid, p_assessment_id uuid, p_tag_id uuid, p_value integer, p_modifier smallint DEFAULT 0, p_comment text DEFAULT NULL::text, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _rubric uuid; _mode text; _note text; _row_at timestamptz;
    _part text := 'tag:' || p_tag_id::text;
    _at timestamptz;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The piece, the student, the competency, then the class, before any mark or score row: the one order every writer of marks
    -- follows (2026121101). Locks nothing for anything that is not this teacher's own.
    perform fv_private.mark_lock_first(p_enrollment_id, p_assessment_id, p_tag_id);
    -- The change's time is read once the lock is held, so saves that waited on one another keep their order.
    _at := fv_private.change_time(p_made_ms_ago);

    select rubric_id, score_mode into _rubric, _mode from assessment where id = p_assessment_id;
    if _rubric is not null then
        raise exception 'tag_score is not used for rubric assessments' using errcode = '22023';
    end if;

    if _mode in ('points', 'complete') then
        -- Checked before the competency rows go: an older save deletes nothing.
        select id, updated_at into _id, _row_at from score
         where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
        if fv_private.mark_held(p_enrollment_id, p_assessment_id, 'value', _row_at) > _at then
            return _id;
        end if;
        delete from tag_score
         where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id and tag_id = p_tag_id;
        return upsert_score(p_enrollment_id, p_assessment_id, p_value, p_made_ms_ago => p_made_ms_ago);
    end if;

    select id, comment, updated_at into _id, _note, _row_at from tag_score
     where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id and tag_id = p_tag_id
       for update;
    -- The newer change wins (2026121801): one older than the mark held changes nothing.
    if fv_private.mark_held(p_enrollment_id, p_assessment_id, _part, _row_at) > _at then
        return _id;
    end if;
    perform fv_private.mark_stamp(p_enrollment_id, p_assessment_id, _part, _at);

    if p_value is null or p_value = 0 then
        -- No level: keep the row only for its comment.
        if p_comment is not null then
            _note := nullif(p_comment, '');
        end if;
        if _note is null then
            delete from tag_score
             where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id and tag_id = p_tag_id;
            return null;
        end if;
        insert into tag_score (enrollment_id, assessment_id, tag_id, value, modifier, comment)
        values (p_enrollment_id, p_assessment_id, p_tag_id, null, 0, _note)
        on conflict (enrollment_id, assessment_id, tag_id) do update
           set value = null, modifier = 0, comment = _note, updated_at = now()
        returning id into _id;
        return _id;
    end if;

    insert into tag_score (enrollment_id, assessment_id, tag_id, value, modifier, comment)
    values (p_enrollment_id, p_assessment_id, p_tag_id, p_value, coalesce(p_modifier, 0), nullif(p_comment, ''))
    on conflict (enrollment_id, assessment_id, tag_id) do update
       set value = excluded.value,
           modifier = excluded.modifier,
           comment = case when p_comment is null then tag_score.comment else nullif(p_comment, '') end,
           updated_at = now()
    returning id into _id;
    return _id;
end; $function$;
revoke all on function public.upsert_tag_score(uuid, uuid, uuid, integer, smallint, text, bigint) from public, anon, authenticated, service_role;
grant execute on function public.upsert_tag_score(uuid, uuid, uuid, integer, smallint, text, bigint) to authenticated, service_role;

drop function if exists public.upsert_rubric_score(uuid, uuid, uuid, integer, smallint, text, text, text);
CREATE OR REPLACE FUNCTION public.upsert_rubric_score(p_enrollment_id uuid, p_assessment_id uuid, p_criterion_id uuid, p_value integer, p_modifier smallint DEFAULT 0, p_comment text DEFAULT NULL::text, p_beyond text DEFAULT NULL::text, p_own_comment text DEFAULT NULL::text, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _note text; _beyond text; _own text; _row_at timestamptz;
    _part text := 'crit:' || p_criterion_id::text;
    _at timestamptz;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The piece, the student, then the class, before any mark row: the one order every writer of marks
    -- follows (2026121101). Locks nothing for anything that is not this teacher's own.
    perform fv_private.mark_lock_first(p_enrollment_id, p_assessment_id);
    -- The change's time is read once the lock is held, so saves that waited on one another keep their order.
    _at := fv_private.change_time(p_made_ms_ago);

    select id, comment, beyond, own_comment, updated_at into _id, _note, _beyond, _own, _row_at from rubric_score
     where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id and criterion_id = p_criterion_id
       for update;
    -- The newer change wins (2026121801): one older than the mark held changes nothing.
    if fv_private.mark_held(p_enrollment_id, p_assessment_id, _part, _row_at) > _at then
        return _id;
    end if;
    perform fv_private.mark_stamp(p_enrollment_id, p_assessment_id, _part, _at);

    if p_value is null or p_value = 0 then
        -- No level: keep the row only for its notes.
        if p_comment is not null then _note := nullif(p_comment, ''); end if;
        if p_beyond is not null then _beyond := nullif(p_beyond, ''); end if;
        if p_own_comment is not null then _own := nullif(p_own_comment, ''); end if;
        if _note is null and _beyond is null and _own is null then
            delete from rubric_score
             where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id and criterion_id = p_criterion_id;
            return null;
        end if;
        insert into rubric_score (enrollment_id, assessment_id, criterion_id, value, modifier, comment, beyond, own_comment)
        values (p_enrollment_id, p_assessment_id, p_criterion_id, null, 0, _note, _beyond, _own)
        on conflict (enrollment_id, assessment_id, criterion_id) do update
           set value = null, modifier = 0, comment = _note, beyond = _beyond, own_comment = _own, updated_at = now()
        returning id into _id;
        return _id;
    end if;

    insert into rubric_score (enrollment_id, assessment_id, criterion_id, value, modifier, comment, beyond, own_comment)
    values (p_enrollment_id, p_assessment_id, p_criterion_id, p_value, coalesce(p_modifier, 0),
            nullif(p_comment, ''), nullif(p_beyond, ''), nullif(p_own_comment, ''))
    on conflict (enrollment_id, assessment_id, criterion_id) do update
       set value = excluded.value,
           modifier = excluded.modifier,
           comment = case when p_comment is null then rubric_score.comment else nullif(p_comment, '') end,
           beyond = case when p_beyond is null then rubric_score.beyond else nullif(p_beyond, '') end,
           own_comment = case when p_own_comment is null then rubric_score.own_comment else nullif(p_own_comment, '') end,
           updated_at = now()
    returning id into _id;
    return _id;
end; $function$;
revoke all on function public.upsert_rubric_score(uuid, uuid, uuid, integer, smallint, text, text, text, bigint) from public, anon, authenticated, service_role;
grant execute on function public.upsert_rubric_score(uuid, uuid, uuid, integer, smallint, text, text, text, bigint) to authenticated, service_role;

drop function if exists public.clear_score(uuid, uuid);
CREATE OR REPLACE FUNCTION public.clear_score(p_enrollment_id uuid, p_assessment_id uuid, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _keep boolean; _row_at timestamptz;
    _at timestamptz;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The piece, the student, then the class, before any score or mark row: the one order every writer of marks
    -- follows (2026121101). Locks nothing for anything that is not this teacher's own.
    perform fv_private.mark_lock_first(p_enrollment_id, p_assessment_id);
    -- The change's time is read once the lock is held, so saves that waited on one another keep their order.
    _at := fv_private.change_time(p_made_ms_ago);

    select id,
           status is not null
           or nullif(btrim(comment), '') is not null
           or report_note is not null,
           updated_at
      into _id, _keep, _row_at
      from score where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id
       for update;

    -- The newer change wins (2026121801): only what is no newer than this Clear is cleared.
    if _id is not null and not (fv_private.mark_held(p_enrollment_id, p_assessment_id, 'value', _row_at) > _at) then
        perform fv_private.mark_freeze_score(p_enrollment_id, p_assessment_id, _row_at);
        if _keep then
            update score set value = null, modifier = 0, updated_at = now() where id = _id;
        else
            delete from score where id = _id;
        end if;
    end if;
    delete from rubric_score r
     where r.enrollment_id = p_enrollment_id and r.assessment_id = p_assessment_id
       and not (fv_private.mark_held(p_enrollment_id, p_assessment_id, 'crit:' || r.criterion_id::text, r.updated_at) > _at);
    delete from tag_score t
     where t.enrollment_id = p_enrollment_id and t.assessment_id = p_assessment_id
       and not (fv_private.mark_held(p_enrollment_id, p_assessment_id, 'tag:' || t.tag_id::text, t.updated_at) > _at);
    perform fv_private.mark_stamp(p_enrollment_id, p_assessment_id, 'marks', _at);
end; $function$;
revoke all on function public.clear_score(uuid, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.clear_score(uuid, uuid, bigint) to authenticated, service_role;

drop function if exists public.set_score_status(uuid, uuid, text);
CREATE OR REPLACE FUNCTION public.set_score_status(p_enrollment_id uuid, p_assessment_id uuid, p_status text, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _row_at timestamptz;
    _at timestamptz;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The piece, the student, then the class, before any score row: the one order every writer of marks
    -- follows (2026121101). Locks nothing for anything that is not this teacher's own.
    perform fv_private.mark_lock_first(p_enrollment_id, p_assessment_id);
    -- The change's time is read once the lock is held, so saves that waited on one another keep their order.
    _at := fv_private.change_time(p_made_ms_ago);
    if p_status is not null and p_status not in ('NS','EXC','LATE') then
        raise exception 'invalid status %', p_status using errcode = '22023';
    end if;

    select id, updated_at into _id, _row_at
      from score where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id
       for update;
    -- The newer change wins (2026121801): one older than the status held changes nothing.
    if fv_private.mark_held(p_enrollment_id, p_assessment_id, 'status', _row_at) > _at then
        return _id;
    end if;
    perform fv_private.mark_freeze_score(p_enrollment_id, p_assessment_id, _row_at);

    if _id is null then
        insert into score (enrollment_id, assessment_id, status)
        values (p_enrollment_id, p_assessment_id, p_status)
        returning id into _id;
    else
        update score set status = p_status, updated_at = now() where id = _id;
    end if;
    perform fv_private.mark_stamp(p_enrollment_id, p_assessment_id, 'status', _at);
    return _id;
end; $function$;
revoke all on function public.set_score_status(uuid, uuid, text, bigint) from public, anon, authenticated, service_role;
grant execute on function public.set_score_status(uuid, uuid, text, bigint) to authenticated, service_role;

drop function if exists public.save_score_comment(uuid, uuid, text);
CREATE OR REPLACE FUNCTION public.save_score_comment(p_enrollment_id uuid, p_assessment_id uuid, p_comment text, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _row_at timestamptz;
    _at timestamptz;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The piece, the student, then the class, before any score row: the one order every writer of marks
    -- follows (2026121101). Locks nothing for anything that is not this teacher's own.
    perform fv_private.mark_lock_first(p_enrollment_id, p_assessment_id);
    -- The change's time is read once the lock is held, so saves that waited on one another keep their order.
    _at := fv_private.change_time(p_made_ms_ago);

    select id, updated_at into _id, _row_at from score
     where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id
       for update;
    -- The newer change wins (2026121801): one older than the comment held changes nothing.
    if fv_private.mark_held(p_enrollment_id, p_assessment_id, 'comment', _row_at) > _at then
        return _id;
    end if;
    perform fv_private.mark_freeze_score(p_enrollment_id, p_assessment_id, _row_at);

    if _id is null then
        insert into score (enrollment_id, assessment_id, comment)
        values (p_enrollment_id, p_assessment_id, p_comment)
        returning id into _id;
    else
        update score set comment = p_comment, updated_at = now() where id = _id;
    end if;
    perform fv_private.mark_stamp(p_enrollment_id, p_assessment_id, 'comment', _at);
    return _id;
end; $function$;
revoke all on function public.save_score_comment(uuid, uuid, text, bigint) from public, anon, authenticated, service_role;
grant execute on function public.save_score_comment(uuid, uuid, text, bigint) to authenticated, service_role;

drop function if exists public.set_rubric_check(uuid, uuid, uuid, boolean);
CREATE OR REPLACE FUNCTION public.set_rubric_check(p_enrollment_id uuid, p_assessment_id uuid, p_check_id uuid, p_on boolean, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _row_at timestamptz; _found boolean;
    _part text := 'check:' || p_check_id::text;
    _at timestamptz;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The piece, the student, then the class, before any mark row: the one order every writer of marks
    -- follows (2026121101). Locks nothing for anything that is not this teacher's own.
    perform fv_private.mark_lock_first(p_enrollment_id, p_assessment_id);
    -- The change's time is read once the lock is held, so saves that waited on one another keep their order.
    _at := fv_private.change_time(p_made_ms_ago);

    -- The check must sit in the rubric the assessment uses. Row security on
    -- the joined tables keeps this to the teacher's own classes.
    if not exists (
        select 1
          from criterion_check ck
          join criterion c on c.id = ck.criterion_id
          join assessment a on a.rubric_id = c.rubric_id
         where ck.id = p_check_id and a.id = p_assessment_id
    ) then
        raise exception 'check % is not in the rubric of assessment %', p_check_id, p_assessment_id
            using errcode = '22023';
    end if;

    select created_at, true into _row_at, _found from rubric_check_score
     where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id and check_id = p_check_id
       for update;
    -- The newer change wins (2026121801): one older than the box held changes nothing.
    if fv_private.mark_held(p_enrollment_id, p_assessment_id, _part, _row_at) > _at then
        return coalesce(_found, false);
    end if;

    if coalesce(p_on, false) then
        insert into rubric_check_score (enrollment_id, assessment_id, check_id)
        values (p_enrollment_id, p_assessment_id, p_check_id)
        on conflict do nothing;
        perform fv_private.mark_stamp(p_enrollment_id, p_assessment_id, _part, _at);
        return true;
    end if;

    delete from rubric_check_score
     where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id and check_id = p_check_id;
    perform fv_private.mark_stamp(p_enrollment_id, p_assessment_id, _part, _at);
    return false;
end;
$function$;
revoke all on function public.set_rubric_check(uuid, uuid, uuid, boolean, bigint) from public, anon, authenticated, service_role;
grant execute on function public.set_rubric_check(uuid, uuid, uuid, boolean, bigint) to authenticated, service_role;

-- == 5. Clear Row and Clear Column: the newer change wins, cell by cell ==
-- Each clears, of every cell it covers, only the parts no newer than it, and keeps its time as `all`.
CREATE OR REPLACE FUNCTION fv_private.mark_clear_all(p_enrollment_ids uuid[], p_assessment_ids uuid[], p_at timestamp with time zone)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _n int; _s record; _v boolean; _st boolean; _c boolean;
begin
    -- A score with no part newer than the Clear goes whole, as before (its Note for the Report with it).
    delete from score s
     where s.enrollment_id = any(p_enrollment_ids) and s.assessment_id = any(p_assessment_ids)
       and not (fv_private.mark_held(s.enrollment_id, s.assessment_id, 'value', s.updated_at) > p_at)
       and not (fv_private.mark_held(s.enrollment_id, s.assessment_id, 'status', s.updated_at) > p_at)
       and not (fv_private.mark_held(s.enrollment_id, s.assessment_id, 'comment', s.updated_at) > p_at);
    get diagnostics _n = row_count;
    -- One with a newer part keeps that part and loses the rest.
    for _s in
        select s.id, s.enrollment_id, s.assessment_id, s.updated_at from score s
         where s.enrollment_id = any(p_enrollment_ids) and s.assessment_id = any(p_assessment_ids)
    loop
        _v := fv_private.mark_held(_s.enrollment_id, _s.assessment_id, 'value', _s.updated_at) > p_at;
        _st := fv_private.mark_held(_s.enrollment_id, _s.assessment_id, 'status', _s.updated_at) > p_at;
        _c := fv_private.mark_held(_s.enrollment_id, _s.assessment_id, 'comment', _s.updated_at) > p_at;
        perform fv_private.mark_freeze_score(_s.enrollment_id, _s.assessment_id, _s.updated_at);
        update score
           set value = case when _v then value end,
               modifier = case when _v then modifier else 0 end,
               out_of = case when _v then out_of end,
               status = case when _st then status end,
               comment = case when _c then comment end,
               updated_at = now()
         where id = _s.id;
        _n := _n + 1;
    end loop;
    delete from rubric_score r
     where r.enrollment_id = any(p_enrollment_ids) and r.assessment_id = any(p_assessment_ids)
       and not (fv_private.mark_held(r.enrollment_id, r.assessment_id, 'crit:' || r.criterion_id::text, r.updated_at) > p_at);
    delete from tag_score t
     where t.enrollment_id = any(p_enrollment_ids) and t.assessment_id = any(p_assessment_ids)
       and not (fv_private.mark_held(t.enrollment_id, t.assessment_id, 'tag:' || t.tag_id::text, t.updated_at) > p_at);
    insert into mark_change (enrollment_id, assessment_id, part, changed_at)
    select e, a, 'all', p_at
      from unnest(p_enrollment_ids) as e, unnest(p_assessment_ids) as a
     where fv_owns_score_cell(e, a)
    on conflict (enrollment_id, assessment_id, part)
    do update set changed_at = greatest(mark_change.changed_at, excluded.changed_at);
    return _n;
end; $function$;
revoke all on function fv_private.mark_clear_all(uuid[], uuid[], timestamptz) from public, anon, authenticated, service_role;
grant execute on function fv_private.mark_clear_all(uuid[], uuid[], timestamptz) to authenticated, service_role;

drop function if exists public.clear_column_scores(uuid);
CREATE OR REPLACE FUNCTION public.clear_column_scores(p_assessment_id uuid, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _at timestamptz;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The class before any score or mark row: the one order every writer of marks follows (2026121101).
    perform fv_private.class_lock_first(array(select course_id from assessment where id = p_assessment_id));
    -- The newer change wins (2026121801), its time read once the lock is held.
    _at := fv_private.change_time(p_made_ms_ago);
    return fv_private.mark_clear_all(
        array(select en.id from assessment a join enrollment en on en.course_id = a.course_id where a.id = p_assessment_id),
        array[p_assessment_id], _at);
end; $function$;
revoke all on function public.clear_column_scores(uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.clear_column_scores(uuid, bigint) to authenticated, service_role;

drop function if exists public.clear_row_scores(uuid, uuid);
CREATE OR REPLACE FUNCTION public.clear_row_scores(p_enrollment_id uuid, p_course_id uuid, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _at timestamptz;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The class before any score or mark row: the one order every writer of marks follows (2026121101).
    perform fv_private.class_lock_first(array[p_course_id]);
    -- The newer change wins (2026121801), its time read once the lock is held.
    _at := fv_private.change_time(p_made_ms_ago);
    -- 2026121715: a piece in Recently Deleted keeps its marks, to come back whole.
    return fv_private.mark_clear_all(
        array[p_enrollment_id],
        array(select id from assessment where course_id = p_course_id and deleted_at is null), _at);
end; $function$;
revoke all on function public.clear_row_scores(uuid, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.clear_row_scores(uuid, uuid, bigint) to authenticated, service_role;

-- == 6. The last check: everything as written ==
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
            ('fv_private.mark_held(uuid,uuid,text,timestamp with time zone)', '2220dfa67c563c29ba38084630a58614', 'authenticated, service_role'),
            ('fv_private.mark_stamp(uuid,uuid,text,timestamp with time zone)', 'ac260e58d3ce04707edafbad9cfd2e0a', 'authenticated, service_role'),
            ('fv_private.mark_freeze_score(uuid,uuid,timestamp with time zone)', 'b010f583a279d120027cd08fda77e9be', 'authenticated, service_role'),
            ('fv_private.mark_rule_since()', '351ddcda6cebafeafc0bed3d359629fe', 'authenticated, service_role'),
            ('fv_private.mark_clear_all(uuid[],uuid[],timestamp with time zone)', '8346174c78c1873c7fb4fa7a365df052', 'authenticated, service_role'),
            ('public.upsert_score(uuid,uuid,numeric,smallint,numeric,bigint)', 'cc11636e91476d4a717d09074f5ab17a', 'authenticated, service_role'),
            ('public.upsert_tag_score(uuid,uuid,uuid,integer,smallint,text,bigint)', 'b5a546ebf6f22106fa02ccaaa45e3d48', 'authenticated, service_role'),
            ('public.upsert_rubric_score(uuid,uuid,uuid,integer,smallint,text,text,text,bigint)', '9c43fba8c0e60c07b6ed4279e7d7793b', 'authenticated, service_role'),
            ('public.clear_score(uuid,uuid,bigint)', '7958d48626719fa774658703fdf2c29c', 'authenticated, service_role'),
            ('public.set_score_status(uuid,uuid,text,bigint)', '70ecdf18ac146752cb307dbf50e835d0', 'authenticated, service_role'),
            ('public.save_score_comment(uuid,uuid,text,bigint)', 'b9359354eeb617c70f1b36cfbaee1ca0', 'authenticated, service_role'),
            ('public.set_rubric_check(uuid,uuid,uuid,boolean,bigint)', '57b63bb0955149c71228428f59dc4646', 'authenticated, service_role'),
            ('public.clear_row_scores(uuid,uuid,bigint)', '9580d353fcc2d2d66db56c30c2339b19', 'authenticated, service_role'),
            ('public.clear_column_scores(uuid,bigint)', '20966bdaeb78ba67f17f96d2169d7fde', 'authenticated, service_role')
            -- FINGERPRINTS-END
        ) as v(fn, becomes, may)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.becomes then
            _bad := _bad || format('%s has md5 %s, not %s', _f.fn, _md5, _f.becomes);
        end if;
        select string_agg(w, ', ' order by w collate "C") into _got
          from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                  from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                 where p.oid = to_regprocedure(_f.fn) and a.grantee <> p.proowner) x;
        if coalesce(_got, '') is distinct from _f.may then
            _bad := _bad || format('grant: %s may be run by %s, not %s', _f.fn, coalesce(_got, 'its owner only'), _f.may);
        end if;
    end loop;
    if not coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.mark_change')), false) then
        _bad := _bad || 'mark_change is missing or has row security off'::text;
    end if;
    if fv_private.mark_rule_since() is null then
        _bad := _bad || 'fv_newer_wins_marker has no row marks'::text;
    end if;
    if (select count(*) from pg_policy where polrelid = to_regclass('public.mark_change')) <> 1 then
        _bad := _bad || 'mark_change does not have its one policy'::text;
    end if;
    select string_agg(grantee || ' ' || privilege_type, ', ' order by grantee collate "C", privilege_type collate "C") into _got
      from information_schema.role_table_grants
     where table_schema = 'public' and table_name = 'mark_change' and grantee in ('PUBLIC', 'anon', 'authenticated', 'service_role');
    if _got is distinct from 'authenticated INSERT, authenticated SELECT, authenticated UPDATE' then
        _bad := _bad || format('mark_change is granted as: %s', coalesce(_got, 'nothing'));
    end if;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

-- PostgREST reads the new functions at once, not at its next schema reload.
notify pgrst, 'reload schema';

commit;
