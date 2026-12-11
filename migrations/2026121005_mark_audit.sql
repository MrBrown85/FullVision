-- 2026121005_mark_audit.sql: the database keeps a history of rubric levels, competency levels and checklist ticks
-- (2026-12-10). NOT APPLIED.
--
-- THIS FILE CHANGES NO EXISTING ROW WHEN APPLIED. It adds one table, public.mark_audit, and from then on every
-- change to a rubric level (rubric_score), a competency level (tag_score) or a checklist tick (rubric_check_score)
-- writes one row in it, whoever makes the change and however. Nothing is written for the past: history starts at
-- the apply.
--
-- == What broke ==
-- 2026121004 made the database write score_audit and term_rating_audit itself. The other three kinds of mark had no
-- history at all: no table, no trigger, no call. A rubric level changed, cleared or lost with a removed criterion left
-- no trace of what it was, who changed it or when.
--
-- == What it changes ==
--   1. public.mark_audit, one row per change: kind ('rubric', 'tag' or 'check'), the cell (enrollment_id,
--      assessment_id, target_id: the criterion, tag or checkbox), course_id, the old and new level and modifier,
--      changed_by and changed_at. A tick is level 1, no tick null; a tick has no modifier.
--      - It names the student's enrollment and the assessment through the same two foreign keys the mark tables
--        have, ON DELETE CASCADE: its rows go when the student is permanently removed from the class, when the
--        assessment is deleted, and with the class.
--      - target_id has NO foreign key, so a mark's history outlives its criterion, tag or checkbox (a criterion
--        removed from a rubric takes every student's level on it, and this history is the only record left).
--      - It does not reference the mark's own row, unlike score_audit (whose rows go with their score): a cleared
--        mark keeps its history.
--      - changed_by names the teacher (ON DELETE SET NULL, as score_audit), null when no one is signed in.
--      - Row security on; one read policy, the owning teacher's cells (fv_owns_score_cell, as the mark tables);
--        no write policy; authenticated may SELECT only. Only the trigger writes it. The app reads none of it yet.
--      - same_teacher on enrollment_id, assessment_id and changed_by, as score_audit has it.
--   2. A trigger, mark_audit, AFTER INSERT OR UPDATE OR DELETE FOR EACH ROW on the three tables, one function for
--      all three (fv_private.mark_audit_row, SECURITY DEFINER, fixed search path, no role may run it):
--        rubric_score, tag_score: a row when the level or its modifier changes. A modifier without a level means
--          nothing, so it counts only with a level: a new row writes one only when it has a level, and a change of
--          comment, beyond or own_comment alone writes none.
--        rubric_check_score: a row is a tick, so an insert writes null -> 1 and a delete 1 -> null.
--        A delete writes old -> null, except when it is the cascade from deleting the student's enrollment or the
--        assessment (the class with them): the parent is checked inside the trigger, and the row could not be kept
--        anyway. A delete through a removed criterion, tag or checkbox is logged.
--   3. fv_retention_cleanup also deletes mark_audit rows older than 2 years, as it does score_audit's, and reports
--      the count as mark_audit_purged. Nothing else in it changes but one comment's arrow, written here in ASCII.
--
-- == What it does to existing rows ==
-- Nothing. No backfill: the marks already saved have no history row until they next change. No function changes its
-- arguments; fv_retention_cleanup's answer gains one key.
--
-- == What applying it accepts ==
--   History starts at the apply. A cleared mark's history is kept for 2 years (or until its student leaves the class
--   for good, its assessment is deleted, or its class is). A restore (import_json_restore) writes one row per restored
--   mark that has a level and differs, and per new tick (a whole class restored into a new class: one row per mark;
--   the biggest class on live, about 4,111). A rubric move
--   (move_rubric_scores) points marks at other criteria without changing a level and writes none. Every save of a
--   level costs one more row insert.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; the running role owns the three mark tables and
-- the three mark_audit's keys reference (enrollment, assessment, teacher), and none forces row security; the three
-- mark tables have the columns the trigger reads; each function it relies on is live's; fv_retention_cleanup is live's
-- (or as this file leaves it, a second run); the new function is absent or as this file leaves it; mark_audit is
-- absent or has exactly the columns this file gives it; no other trigger is named mark_audit. Its last step checks
-- that everything came out as written.
--
-- == What it does not depend on ==
-- Collation and locale: nothing is sorted or compared as text but fixed words. Time zone: changed_at is a
-- timestamptz; the purge compares instants. Version: the guard stops on anything but 17. Search path: the file sets
-- its own and the function pins its own. The applying role: its ownership is checked; grants are by name. Plain
-- ASCII, no backslash-u.
--
-- == Locks ==
-- The file takes SHARE ROW EXCLUSIVE on rubric_score, tag_score and rubric_check_score (the three CREATE TRIGGERs) and
-- on enrollment, assessment and teacher (mark_audit's foreign keys): writes to those six wait, reads do not. A 5 s
-- lock timeout stops it instead of queueing behind a long transaction. A save waiting behind it goes ahead when it
-- commits and writes its history row. Once applied, a trigger's insert takes KEY SHARE on the enrollment, assessment
-- and teacher rows, as the mark's own foreign keys already do.
--
-- == How to apply ==
-- Only on the owner's OK (rule 1). Rehearsed on a throwaway PostgreSQL 17
-- (local-test/sections/2026-12-10-mark-audit.md).
--   0. local-test/mark-audit-live-precheck.sql, read-only. Expected: no row NOT OK.
--   1. This whole file as one migration named mark_audit.
--   2. local-test/mark-audit-live-postcheck.sql. Every row ok.
-- Fast stop, if saves fail after the apply: drop trigger mark_audit on public.rubric_score; drop trigger mark_audit on
-- public.tag_score; drop trigger mark_audit on public.rubric_check_score; (saves then work and write no history;
-- mark_audit and its rows stay). Full removal: local-test/mark-audit-undo.sql drops the triggers, the function and
-- mark_audit with its rows, and puts fv_retention_cleanup back byte for byte.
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
    if exists (select 1 from unnest(array['public.rubric_score', 'public.tag_score', 'public.rubric_check_score',
                                          'public.enrollment', 'public.assessment', 'public.teacher']) t
                left join pg_class c on c.oid = to_regclass(t)
                where c.relowner is distinct from _me or c.relforcerowsecurity) then
        raise exception 'Run this as the owner of the three mark tables, enrollment, assessment and teacher, none forcing row security (% is not). Nothing was changed.', current_user;
    end if;
    -- The columns the trigger reads, with their types.
    for _f in
        select * from (values
            ('public.rubric_score', 'enrollment_id uuid, assessment_id uuid, criterion_id uuid, value integer, modifier smallint, course_id uuid'),
            ('public.tag_score', 'enrollment_id uuid, assessment_id uuid, tag_id uuid, value integer, modifier smallint, course_id uuid'),
            ('public.rubric_check_score', 'enrollment_id uuid, assessment_id uuid, check_id uuid, course_id uuid')
        ) as v(t, cols)
    loop
        select string_agg(attname || ' ' || format_type(atttypid, atttypmod), ', ' order by attnum) into _c
          from pg_attribute
         where attrelid = to_regclass(_f.t) and attnum > 0 and not attisdropped
           and attname in ('enrollment_id', 'assessment_id', 'criterion_id', 'tag_id', 'check_id', 'value', 'modifier', 'course_id');
        if _c is distinct from _f.cols then
            raise exception '% is not as expected (found %). Nothing was changed.', _f.t, _c;
        end if;
    end loop;
    -- mark_audit: absent, or as this file leaves it (a second run).
    select string_agg(attname || ' ' || format_type(atttypid, atttypmod), ', ' order by attnum) into _c
      from pg_attribute where attrelid = to_regclass('public.mark_audit') and attnum > 0 and not attisdropped;
    if _c is not null and _c <> 'id uuid, kind text, enrollment_id uuid, assessment_id uuid, course_id uuid, target_id uuid, '
                              || 'old_value integer, new_value integer, old_modifier smallint, new_modifier smallint, '
                              || 'changed_by uuid, changed_at timestamp with time zone' then
        raise exception 'public.mark_audit already exists, and is not as this file leaves it (found %). Nothing was changed.', _c;
    end if;
    -- Relied on, as live has it.
    for _f in
        select * from (values
            ('public.fv_owns_score_cell(uuid,uuid)', 'af9e8c17c46771a9d5b8e1fd52c9e8d2'),
            ('fv_private.same_teacher()', '81cd77e2e122e6b12562a3ff412871f0'),
            ('fv_private.same_teacher_problem(jsonb,text[])', 'c79c97b49b7d5d31b1e9e72c9f4145a1'),
            ('fv_private.teacher_of(text,uuid)', 'a722b3c4140ec5c9b5439a3551ff3d4b')
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- Replaced: as live has it, or as this file leaves it (a second run). New: absent, or as this file leaves it.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('public.fv_retention_cleanup()', 'a8da46d6664ba5956f4215ba3b2ada39', '3c196d813950a92e1838e4de40f87887'),
            ('fv_private.mark_audit_row()', 'absent', '5e1f57764bda678baeeceae5512c6d57')
            -- FINGERPRINTS-END
        ) as v(fn, before, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.before and _md5 <> _f.becomes then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.before;
        end if;
    end loop;
    if exists (select 1 from pg_trigger where tgname = 'mark_audit' and not tgisinternal
                and tgrelid not in ('public.rubric_score'::regclass, 'public.tag_score'::regclass, 'public.rubric_check_score'::regclass)) then
        raise exception 'a trigger named mark_audit is on another table. Nothing was changed.';
    end if;
end
$guard$;

-- == 1. The table ==
create table if not exists public.mark_audit (
    id            uuid primary key default gen_random_uuid(),
    kind          text not null check (kind in ('rubric', 'tag', 'check')),
    enrollment_id uuid not null,
    assessment_id uuid not null,
    course_id     uuid not null,
    target_id     uuid not null,
    old_value     integer,
    new_value     integer,
    old_modifier  smallint,
    new_modifier  smallint,
    changed_by    uuid references public.teacher (id) on delete set null,
    changed_at    timestamptz not null default now(),
    -- The mark tables' own two keys: the history goes with the student's enrollment, the assessment and the class.
    constraint mark_audit_enrollment_id_fkey foreign key (enrollment_id, course_id)
        references public.enrollment (id, course_id) match full on delete cascade,
    constraint mark_audit_assessment_id_fkey foreign key (assessment_id, course_id)
        references public.assessment (id, course_id) match full on delete cascade
);

-- One cell's history, newest first; it also serves the enrollment key's cascade.
create index if not exists mark_audit_cell_idx on public.mark_audit (enrollment_id, assessment_id, target_id, changed_at desc);
-- The assessment key's cascade (an assessment deleted, a class deleted).
create index if not exists mark_audit_assessment_idx on public.mark_audit (assessment_id);
-- fv_retention_cleanup's 2-year purge.
create index if not exists mark_audit_changed_at_idx on public.mark_audit (changed_at);

alter table public.mark_audit enable row level security;
drop policy if exists mark_audit_read on public.mark_audit;
create policy mark_audit_read on public.mark_audit for select to authenticated
    using (fv_owns_score_cell(enrollment_id, assessment_id));
-- Supabase's default privileges give a new table to every API role: read only, for a signed-in teacher.
revoke all on table public.mark_audit from public, anon, authenticated, service_role;
grant select on table public.mark_audit to authenticated;

create or replace trigger same_teacher before insert or update of enrollment_id, assessment_id, changed_by on public.mark_audit
    for each row execute function fv_private.same_teacher('enrollment_id:enrollment', 'assessment_id:assessment', 'changed_by:teacher');

-- == 2. The history rows, written by the database ==
-- tg_argv[0] is the kind. PL/pgSQL compiles a trigger function once per table, so each branch reads only its own
-- table's columns.
create or replace function fv_private.mark_audit_row() returns trigger
    language plpgsql security definer set search_path = public, pg_temp
as $$
declare
    _old    integer;
    _new    integer;
    _old_m  smallint;
    _new_m  smallint;
    _target uuid;
begin
    if tg_argv[0] = 'check' then
        -- A row is a tick: inserting it ticks, deleting it unticks. An update only moves it (move_rubric_scores).
        _old := case when tg_op = 'INSERT' then null else 1 end;
        _new := case when tg_op = 'DELETE' then null else 1 end;
        _target := coalesce(new.check_id, old.check_id);
    else
        -- OLD is null for an insert and NEW for a delete. A modifier counts only with a level.
        _old := old.value;
        _new := new.value;
        _old_m := case when _old is not null then old.modifier end;
        _new_m := case when _new is not null then new.modifier end;
        if tg_argv[0] = 'rubric' then
            _target := coalesce(new.criterion_id, old.criterion_id);
        else
            _target := coalesce(new.tag_id, old.tag_id);
        end if;
    end if;
    if _old is not distinct from _new and _old_m is not distinct from _new_m then
        return null;
    end if;
    -- The cascade from deleting the enrollment or the assessment (or the class): the history goes with them.
    if tg_op = 'DELETE' and not (exists (select 1 from enrollment where id = old.enrollment_id)
                                 and exists (select 1 from assessment where id = old.assessment_id)) then
        return null;
    end if;
    insert into mark_audit (kind, enrollment_id, assessment_id, course_id, target_id,
                            old_value, new_value, old_modifier, new_modifier, changed_by)
    values (tg_argv[0], coalesce(new.enrollment_id, old.enrollment_id), coalesce(new.assessment_id, old.assessment_id),
            coalesce(new.course_id, old.course_id), _target, _old, _new, _old_m, _new_m, (select auth.uid()));
    return null;
end;
$$;

revoke all on function fv_private.mark_audit_row() from public, anon, authenticated, service_role;

create or replace trigger mark_audit after insert or update or delete on public.rubric_score
    for each row execute function fv_private.mark_audit_row('rubric');
create or replace trigger mark_audit after insert or update or delete on public.tag_score
    for each row execute function fv_private.mark_audit_row('tag');
create or replace trigger mark_audit after insert or update or delete on public.rubric_check_score
    for each row execute function fv_private.mark_audit_row('check');

-- == 3. The 2-year purge covers mark_audit ==
CREATE OR REPLACE FUNCTION public.fv_retention_cleanup()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _teachers_purged int;
    _courses_purged int;
    _students_purged int;
    _purge_students uuid[];
    _score_audit_purged int;
    _tr_audit_purged    int;
    _mark_audit_purged  int;
begin
    -- Hard-delete teachers whose soft-delete passed the 30-day grace window.
    -- Cascades: teacher -> student/enrollment/score/observation/term_rating/etc.
    delete from teacher
     where deleted_at is not null
       and deleted_at < now() - interval '30 days';
    get diagnostics _teachers_purged = row_count;

    -- Hard-delete classes whose soft-delete passed the 30-day grace window.
    -- Cascades through enrollment, assessment, observation, etc. Remember
    -- their students first so the ones left with no class go too.
    select coalesce(array_agg(distinct e.student_id), '{}')
      into _purge_students
      from enrollment e
      join course c on c.id = e.course_id
     where c.deleted_at is not null
       and c.deleted_at < now() - interval '30 days';

    delete from course
     where deleted_at is not null
       and deleted_at < now() - interval '30 days';
    get diagnostics _courses_purged = row_count;

    delete from student s
     where s.id = any(_purge_students)
       and not exists (select 1 from enrollment e where e.student_id = s.id);
    get diagnostics _students_purged = row_count;

    -- Audit retention: 2 years.
    delete from score_audit where changed_at < now() - interval '2 years';
    get diagnostics _score_audit_purged = row_count;

    delete from term_rating_audit where changed_at < now() - interval '2 years';
    get diagnostics _tr_audit_purged = row_count;

    delete from mark_audit where changed_at < now() - interval '2 years';
    get diagnostics _mark_audit_purged = row_count;

    return jsonb_build_object(
        'teachers_purged',     _teachers_purged,
        'courses_purged',      _courses_purged,
        'students_purged',     _students_purged,
        'score_audit_purged',  _score_audit_purged,
        'term_rating_audit_purged', _tr_audit_purged,
        'mark_audit_purged',   _mark_audit_purged,
        'ran_at', now()
    );
end; $function$;

-- == 4. Everything came out as written ==
do $lastcheck$
declare
    _f record;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN check
            ('public.fv_retention_cleanup()', '3c196d813950a92e1838e4de40f87887'),
            ('fv_private.mark_audit_row()', '5e1f57764bda678baeeceae5512c6d57')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        if coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent') <> _f.becomes then
            raise exception '% did not come out as written. Nothing was changed.', _f.fn;
        end if;
    end loop;
    if (select count(*) from pg_trigger t
         where t.tgname = 'mark_audit' and not t.tgisinternal and t.tgenabled = 'O' and t.tgtype = 29
           and t.tgfoid = 'fv_private.mark_audit_row()'::regprocedure
           and (t.tgrelid, encode(t.tgargs, 'escape')) in (('public.rubric_score'::regclass, 'rubric\000'),
                                                           ('public.tag_score'::regclass, 'tag\000'),
                                                           ('public.rubric_check_score'::regclass, 'check\000'))) <> 3 then
        raise exception 'the three mark_audit triggers are not as written. Nothing was changed.';
    end if;
    if not exists (select 1 from pg_trigger t where t.tgrelid = 'public.mark_audit'::regclass and t.tgname = 'same_teacher'
                    and not t.tgisinternal and t.tgenabled = 'O') then
        raise exception 'the same_teacher trigger on mark_audit is missing. Nothing was changed.';
    end if;
    if has_function_privilege('anon', 'fv_private.mark_audit_row()', 'execute')
       or has_function_privilege('authenticated', 'fv_private.mark_audit_row()', 'execute')
       or has_function_privilege('service_role', 'fv_private.mark_audit_row()', 'execute') then
        raise exception 'a role may run fv_private.mark_audit_row. Nothing was changed.';
    end if;
    if not (select relrowsecurity from pg_class where oid = 'public.mark_audit'::regclass)
       or (select count(*) from pg_policy where polrelid = 'public.mark_audit'::regclass) <> 1
       or not exists (select 1 from pg_policy where polrelid = 'public.mark_audit'::regclass and polname = 'mark_audit_read' and polcmd = 'r')
       or exists (select 1 from information_schema.role_table_grants g
                   where g.table_schema = 'public' and g.table_name = 'mark_audit'
                     and g.grantee in ('PUBLIC', 'anon', 'authenticated', 'service_role')
                     and not (g.grantee = 'authenticated' and g.privilege_type = 'SELECT'))
       or not has_table_privilege('authenticated', 'public.mark_audit', 'select') then
        raise exception 'mark_audit''s row security, policy or grants are not as written. Nothing was changed.';
    end if;
end
$lastcheck$;

commit;
