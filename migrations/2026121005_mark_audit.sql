-- 2026121005_mark_audit.sql: the database keeps a history of rubric levels, competency levels and checklist ticks
-- (2026-12-10). NOT APPLIED.
--
-- THIS FILE CHANGES NO EXISTING ROW WHEN APPLIED. It adds one table, public.mark_audit, and from then on every
-- change to a rubric level (rubric_score), a competency level (tag_score) or a checklist tick (rubric_check_score)
-- writes its rows there, whoever makes the change and however: a save, a clear, a restore, a move to another
-- criterion or student, a straight write to the table. Nothing is written for the past: history starts at the apply.
--
-- == What broke ==
-- 2026121004 made the database write score_audit and term_rating_audit itself. The other three kinds of mark had no
-- history at all: no table, no trigger, no call. A rubric level changed, cleared, moved or lost with a removed
-- criterion left no trace of what it was, who changed it or when.
--
-- == What it changes ==
--   1. public.mark_audit, one row per change of a cell: kind ('rubric', 'tag' or 'check'), the cell (enrollment_id,
--      assessment_id, target_id: the criterion, tag or checkbox), course_id, the old and new level and modifier,
--      changed_by and changed_at. A tick is level 1, no tick null; a tick has no modifier.
--      - No foreign key to the enrollment (see Locks: a key would lock it from inside every save, after the class's
--        lock, and deadlock). Its rows go with it all the same: a trigger, mark_audit_gone, AFTER DELETE on enrollment
--        deletes the history of the enrollments deleted, in the same statement, so the history goes when the student
--        is permanently removed from the class, and with the class (which deletes its enrollments).
--      - assessment_id is a plain value, no key, as target_id is: the history of a piece deleted for good is kept, for
--        the 2 years (Colin, Dec 10: docs/plans/recently-deleted-plan.md, "Colin's Answers", 5). Ownership is read
--        through the enrollment, so it is decided when the piece is gone.
--      - target_id has no foreign key either, so a mark's history outlives its criterion, tag or checkbox (a criterion
--        removed from a rubric takes every student's level on it, and this history is the only record left).
--      - It does not reference the mark's own row, unlike score_audit (whose rows go with their score): a cleared
--        mark keeps its history.
--      - changed_by is the signed-in teacher, null when no one is signed in. No key to teacher either (unlike
--        score_audit's): a key's check would lock the teacher's row from inside every save, and same_teacher already
--        holds it to the class's own teacher, whose purge takes the class and so this history with it.
--      - Row security on; one read policy, the owning teacher's students (fv_owns_enrollment: the piece may be gone);
--        no write policy; authenticated may SELECT only, and no other role anything. Only the trigger writes it. The
--        app reads none of it yet.
--      - same_teacher on enrollment_id, assessment_id and changed_by, as score_audit has it (a piece already deleted
--        names no teacher, and same_teacher passes over it: the enrollment still holds the row to its class).
--   2. A trigger, mark_audit, AFTER INSERT OR UPDATE OR DELETE FOR EACH ROW on the three tables, one function for
--      all three (fv_private.mark_audit_row, SECURITY DEFINER, fixed search path, no role may run it):
--        rubric_score, tag_score: a row when the level or its modifier changes. A modifier without a level means
--          nothing, so it counts only with a level: a new row writes one only when it has a level, and a change of
--          comment, beyond or own_comment alone writes none.
--        rubric_check_score: a row is a tick, so an insert writes null -> 1 and a delete 1 -> null.
--        A move (an update that makes the row another cell: its enrollment, assessment, or criterion, tag or
--          checkbox changes, as move_rubric_scores does) writes two rows with the same changed_at: the old cell
--          old -> null and the new cell null -> new (each only if it has a level or a tick).
--        A delete writes old -> null, except when it is the cascade from deleting the student's enrollment or the
--          class: the two are checked inside the trigger, and the history goes with them anyway. A delete through a
--          removed criterion, tag or checkbox, or through the piece deleted for good, is logged: that history is
--          kept, so it ends by saying the mark was removed.
--   3. fv_retention_cleanup also deletes mark_audit rows older than 2 years, as it does score_audit's, and reports
--      the count as mark_audit_purged. Nothing else in it changes but one comment's arrow, written here in ASCII.
--
-- == What it does to existing rows ==
-- Nothing. No backfill: the marks already saved have no history row until they next change. No function changes its
-- arguments; fv_retention_cleanup's answer gains one key.
--
-- == What applying it accepts ==
--   History starts at the apply. A cleared mark's history is kept for 2 years (or until its student leaves the class
--   for good, or its class is deleted), and so is the history of a piece deleted for good: deleting a piece writes one
--   row per level and tick it had (a 30-student piece of 10 criteria with a tick on each: 600 rows). A restore
--   (import_json_restore) writes one row per restored mark that has a level and differs, and per new tick (a whole
--   class restored into a new class: one row per mark; the biggest class on live, about 4,111). A rubric move writes
--   two rows per level and per tick it moves. Every save of a level costs one more row insert.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; the running role owns the three mark tables and
-- enrollment (it puts triggers on all four), and none forces row security; the three mark tables have the columns the
-- trigger reads; each function it relies on is live's; fv_retention_cleanup
-- is live's (or as this file leaves it, a second run); the two new functions are absent or as this file leaves them;
-- mark_audit is absent or has exactly the columns this file gives it; no other table has a trigger named mark_audit or
-- mark_audit_gone. Its last step checks that everything came out as written, and that no role but the owner may run
-- either function or write the table (read from the ACLs, every role).
--
-- == What it does not depend on ==
-- Collation and locale: nothing is sorted or compared as text but fixed words. Time zone: changed_at is a
-- timestamptz; the purge compares instants. Version: the guard stops on anything but 17. Search path: the file sets
-- its own and the functions pin their own. The applying role: its ownership is checked; grants are by name, and every
-- other grantee is revoked. Plain ASCII, no backslash-u.
--
-- == Locks ==
-- The one lock order the writers of these tables and their parents follow (read from every function in the baseline
-- that takes FOR UPDATE, FOR NO KEY UPDATE, FOR SHARE or FOR KEY SHARE on assessment, enrollment, course, teacher or
-- the class's course_sync_cursor row, or calls _grade_return_lock): a parent row first (the assessment, the enrollment,
-- the teacher), then the class's lock (its course_sync_cursor row, taken by every write's course_sync_cursor_* trigger
-- and by _grade_return_lock), then the rows under it. set_assessment_student_work and set_assessment_recording take
-- the assessment FOR UPDATE, change_groups and student_submit._team_begin FOR NO KEY UPDATE, delete_withdrawn_student
-- the enrollment FOR UPDATE, save_push_subscription the teacher FOR UPDATE, each before the class lock.
-- A mark write cannot take its parents first: a level, clear or move takes the class lock in its first row's
-- course_sync_cursor trigger, and clear_score, clear_row_scores and clear_column_scores in the score statement before
-- they reach the marks. So the history takes no lock on any other row at all: its insert locks only its own new row.
-- mark_audit has no foreign key (a key's check takes KEY SHARE on the row it names: on the enrollment and assessment
-- after the class lock, which deadlocked against the Student Work settings save in review; on the teacher, a pause
-- inside the save that let the cycles below meet more often), and the existence check for a delete is a plain read.
-- It joins no cycle and adds no wait, whichever order the row triggers fire in. mark_audit_gone runs inside a delete
-- of the enrollment, which already holds that row, and locks only the history rows it deletes.
-- local-test/grade_audit.py's mark_locks proves it: every writer and parent locker above, against each other in both
-- orders, paused before each shared resource, before and after the file: the same deadlocks, none new. (The ones
-- there are before it, between a save that locks its level row and then the class, and a clear, move, restore or
-- delete that locks the class and then the rows, are the database's as it is on live; the pull request reports them.)
-- Applying: SHARE ROW EXCLUSIVE on rubric_score, tag_score, rubric_check_score and enrollment (the four CREATE
-- TRIGGERs): writes to those four wait, reads do not. A 5 s lock timeout stops it instead of queueing behind a long
-- transaction. A save waiting behind it goes ahead when it commits and writes its
-- history row.
-- Fast stop (local-test/mark-audit-fast-stop.sql): ALTER TABLE ... DISABLE TRIGGER mark_audit on the three tables,
-- SHARE ROW EXCLUSIVE, so reads go on while it waits; writes wait at most its 2 s lock timeout. Full removal
-- (local-test/mark-audit-undo.sql): DROP TRIGGER and DROP TABLE take ACCESS EXCLUSIVE on the four tables and on
-- mark_audit, so while it waits, reads of those tables queue too: at most its 2 s lock timeout, then it stops with
-- nothing changed.
--
-- == How to apply ==
-- Only on the owner's OK (rule 1). Rehearsed on a throwaway PostgreSQL 17
-- (local-test/sections/2026-12-10-mark-audit.md).
--   0. local-test/mark-audit-live-precheck.sql, read-only. Expected: no row NOT OK.
--   1. This whole file as one migration named mark_audit.
--   2. local-test/mark-audit-live-postcheck.sql. Every row ok.
-- RUN IT ONCE. Its guards accept a second run, but once the history is on, a second run can deadlock with saves: it
-- locks mark_audit (DROP POLICY, CREATE POLICY, the same_teacher trigger) before the mark tables (the three CREATE
-- TRIGGERs), and a save locks the mark tables and then mark_audit. In the second review, under six saving sessions,
-- 11 of 15 second runs stopped with "deadlock detected" and 53 saves were cancelled. If it must run again, run
-- local-test/mark-audit-fast-stop.sql first (clean 4 of 4 under the same load), then this file, which turns the
-- history back on. A stray grant the post-check finds needs no second run: revoke it by name, one statement,
--   revoke all on table public.mark_audit from <role>;              (a role other than authenticated)
--   revoke all on function fv_private.mark_audit_row() from <role>;  (or fv_private.mark_audit_gone())
-- where <role> is the grantee: select grantee, privilege_type from information_schema.role_table_grants
-- where table_name = 'mark_audit';
-- Fast stop, if saves fail after the apply: local-test/mark-audit-fast-stop.sql (saves then work and write no history;
-- mark_audit and its rows stay; its last lines say how to turn the history back on). Full removal, after the fast
-- stop: local-test/mark-audit-undo.sql drops the triggers, the two functions and mark_audit with its rows, and puts
-- fv_retention_cleanup back byte for byte.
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
                                          'public.enrollment']) t
                left join pg_class c on c.oid = to_regclass(t)
                where c.relowner is distinct from _me or c.relforcerowsecurity) then
        raise exception 'Run this as the owner of the three mark tables and enrollment, none forcing row security (% is not). Nothing was changed.', current_user;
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
            ('public.fv_owns_enrollment(uuid)', '728526648388367393162be706f7f9ea'),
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
            ('fv_private.mark_audit_row()', 'absent', '0a7ae6efd8df67ddc1fafaa05e1d3e93'),
            ('fv_private.mark_audit_gone()', 'absent', 'e80eb0d226991013dfbc969b5a94c5b5')
            -- FINGERPRINTS-END
        ) as v(fn, before, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.before and _md5 <> _f.becomes then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.before;
        end if;
    end loop;
    if exists (select 1 from pg_trigger where tgname = 'mark_audit' and not tgisinternal
                and tgrelid not in ('public.rubric_score'::regclass, 'public.tag_score'::regclass, 'public.rubric_check_score'::regclass))
       or exists (select 1 from pg_trigger where tgname = 'mark_audit_gone' and not tgisinternal
                   and tgrelid <> 'public.enrollment'::regclass) then
        raise exception 'a trigger named mark_audit or mark_audit_gone is on another table. Nothing was changed.';
    end if;
end
$guard$;

-- == 1. The table ==
-- No foreign key: a key's check locks the row it names (KEY SHARE) from inside a save that already holds the class's
-- lock (Locks, above). mark_audit_gone (section 2) deletes the history with its enrollment instead; a piece's history
-- outlives the piece.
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
    changed_by    uuid,
    changed_at    timestamptz not null default now()
);

-- One cell's history, newest first; it also serves mark_audit_gone. (Nothing deletes by assessment: no index on it.)
create index if not exists mark_audit_cell_idx on public.mark_audit (enrollment_id, assessment_id, target_id, changed_at desc);
-- fv_retention_cleanup's 2-year purge.
create index if not exists mark_audit_changed_at_idx on public.mark_audit (changed_at);

alter table public.mark_audit enable row level security;
drop policy if exists mark_audit_read on public.mark_audit;
create policy mark_audit_read on public.mark_audit for select to authenticated
    using (fv_owns_enrollment(enrollment_id));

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
    _old_t  uuid;
    _new_t  uuid;
    _by     uuid := (select auth.uid());
begin
    -- OLD is null for an insert and NEW for a delete.
    if tg_argv[0] = 'check' then
        -- A row is a tick: inserting it ticks, deleting it unticks.
        _old := case when tg_op = 'INSERT' then null else 1 end;
        _new := case when tg_op = 'DELETE' then null else 1 end;
        _old_t := old.check_id;
        _new_t := new.check_id;
    else
        -- A modifier counts only with a level.
        _old := old.value;
        _new := new.value;
        _old_m := case when _old is not null then old.modifier end;
        _new_m := case when _new is not null then new.modifier end;
        if tg_argv[0] = 'rubric' then
            _old_t := old.criterion_id;
            _new_t := new.criterion_id;
        else
            _old_t := old.tag_id;
            _new_t := new.tag_id;
        end if;
    end if;
    -- A move: the row becomes another cell. The old cell is cleared and the new one set, at the same changed_at.
    if tg_op = 'UPDATE' and (old.enrollment_id, old.assessment_id, _old_t) is distinct from (new.enrollment_id, new.assessment_id, _new_t) then
        if _old is not null then
            insert into mark_audit (kind, enrollment_id, assessment_id, course_id, target_id,
                                    old_value, new_value, old_modifier, new_modifier, changed_by)
            values (tg_argv[0], old.enrollment_id, old.assessment_id, old.course_id, _old_t, _old, null, _old_m, null, _by);
        end if;
        if _new is not null then
            insert into mark_audit (kind, enrollment_id, assessment_id, course_id, target_id,
                                    old_value, new_value, old_modifier, new_modifier, changed_by)
            values (tg_argv[0], new.enrollment_id, new.assessment_id, new.course_id, _new_t, null, _new, null, _new_m, _by);
        end if;
        return null;
    end if;
    if _old is not distinct from _new and _old_m is not distinct from _new_m then
        return null;
    end if;
    -- The cascade from deleting the enrollment or the class: the history goes with them. (A piece deleted for good
    -- is logged: its history is kept.) Plain reads: they lock nothing.
    if tg_op = 'DELETE' and not (exists (select 1 from enrollment where id = old.enrollment_id)
                                 and exists (select 1 from course where id = old.course_id)) then
        return null;
    end if;
    insert into mark_audit (kind, enrollment_id, assessment_id, course_id, target_id,
                            old_value, new_value, old_modifier, new_modifier, changed_by)
    values (tg_argv[0], coalesce(new.enrollment_id, old.enrollment_id), coalesce(new.assessment_id, old.assessment_id),
            coalesce(new.course_id, old.course_id), coalesce(_new_t, _old_t), _old, _new, _old_m, _new_m, _by);
    return null;
end;
$$;

-- The history of the enrollments a statement deleted, in that statement: what a key ON DELETE CASCADE would do. It
-- runs after the statement's row triggers, the mark tables' own cascades among them.
create or replace function fv_private.mark_audit_gone() returns trigger
    language plpgsql security definer set search_path = public, pg_temp
as $$
begin
    delete from mark_audit m using old_rows o where m.enrollment_id = o.id;
    return null;
end;
$$;

create or replace trigger mark_audit after insert or update or delete on public.rubric_score
    for each row execute function fv_private.mark_audit_row('rubric');
create or replace trigger mark_audit after insert or update or delete on public.tag_score
    for each row execute function fv_private.mark_audit_row('tag');
create or replace trigger mark_audit after insert or update or delete on public.rubric_check_score
    for each row execute function fv_private.mark_audit_row('check');
create or replace trigger mark_audit_gone after delete on public.enrollment
    referencing old table as old_rows for each statement execute function fv_private.mark_audit_gone();

-- == Who may do what ==
-- Supabase's default privileges give a new table and function to every API role, and live may give them to others
-- (the edge functions' logins): every grantee but the owner is revoked, then a signed-in teacher may read the table.
do $grants$
declare
    _r record;
begin
    for _r in
        select distinct a.grantee from pg_class c, aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a
         where c.oid = 'public.mark_audit'::regclass and a.grantee <> c.relowner
    loop
        execute format('revoke all on table public.mark_audit from %s',
                       case when _r.grantee = 0 then 'public' else quote_ident(_r.grantee::regrole::text) end);
    end loop;
    for _r in
        select distinct p.oid, a.grantee from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
         where p.oid in ('fv_private.mark_audit_row()'::regprocedure, 'fv_private.mark_audit_gone()'::regprocedure)
           and a.grantee <> p.proowner
    loop
        execute format('revoke all on function %s from %s', _r.oid::regprocedure,
                       case when _r.grantee = 0 then 'public' else quote_ident(_r.grantee::regrole::text) end);
    end loop;
end
$grants$;
grant select on table public.mark_audit to authenticated;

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
            ('fv_private.mark_audit_row()', '0a7ae6efd8df67ddc1fafaa05e1d3e93'),
            ('fv_private.mark_audit_gone()', 'e80eb0d226991013dfbc969b5a94c5b5')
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
                                                           ('public.rubric_check_score'::regclass, 'check\000'))) <> 3
       or (select count(*) from pg_trigger t
            where t.tgname = 'mark_audit_gone' and not t.tgisinternal and t.tgenabled = 'O' and t.tgtype = 8
              and t.tgoldtable = 'old_rows' and t.tgfoid = 'fv_private.mark_audit_gone()'::regprocedure
              and t.tgrelid = 'public.enrollment'::regclass) <> 1 then
        raise exception 'the mark_audit and mark_audit_gone triggers are not as written. Nothing was changed.';
    end if;
    if not exists (select 1 from pg_trigger t where t.tgrelid = 'public.mark_audit'::regclass and t.tgname = 'same_teacher'
                    and not t.tgisinternal and t.tgenabled = 'O') then
        raise exception 'the same_teacher trigger on mark_audit is missing. Nothing was changed.';
    end if;
    -- Every role, read from the ACLs (PUBLIC is grantee 0): none but the owner may run either function or write the
    -- table, and only authenticated, besides the owner, may read it.
    if exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                where p.oid in ('fv_private.mark_audit_row()'::regprocedure, 'fv_private.mark_audit_gone()'::regprocedure)
                  and a.grantee <> p.proowner)
       or exists (select 1 from pg_class c, aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a
                   where c.oid = 'public.mark_audit'::regclass and a.grantee <> c.relowner
                     and not (a.grantee = 'authenticated'::regrole and a.privilege_type = 'SELECT'))
       or not has_table_privilege('authenticated', 'public.mark_audit', 'select') then
        raise exception 'a role but the owner may run the history functions or write mark_audit. Nothing was changed.';
    end if;
    if not (select relrowsecurity from pg_class where oid = 'public.mark_audit'::regclass)
       or (select count(*) from pg_policy where polrelid = 'public.mark_audit'::regclass) <> 1
       or not exists (select 1 from pg_policy where polrelid = 'public.mark_audit'::regclass and polname = 'mark_audit_read' and polcmd = 'r') then
        raise exception 'mark_audit''s row security or policy is not as written. Nothing was changed.';
    end if;
end
$lastcheck$;

commit;
