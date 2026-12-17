-- 2026121710_score_history_stands_alone.sql: a score's history outlives the score (2026-12-17). Not applied.
-- The plan: docs/plans/recently-deleted-plan.md (section 5). First of seven (2026121710 to 16); needs none of the others.
-- It writes to every existing score_audit row (three new columns filled from its score), so it needs Colin's review
-- (CLAUDE.md rule 2).
--
-- == What broke, and why this file ==
-- score_audit (2026121004) points at its score with ON DELETE CASCADE: clear a score with Clear Row or Clear Column,
-- or delete an assessment, and its history goes with it. Colin, 2026-12-10: "Deleted scores should keep their
-- history", for 2 years, also for an assessment deleted for good (his answers 4 and 5). mark_audit (2026121005)
-- already works that way for rubric levels, competency levels and ticks; score_audit is brought to the same rules.
--
-- == What it changes ==
-- 1. score_audit gains enrollment_id, assessment_id and course_id, filled for every row now there from its score.
--    The foreign key to score is dropped; score_id stays, a plain column. No foreign key to the assessment or the
--    student: the first would lose the history when the piece is deleted for good, the second would lock the student
--    inside a save that holds the class's lock (as mark_audit has none).
-- 2. fv_private.score_audit_row also runs when a score row is deleted and writes its old value to nothing, unless
--    the student or the class is what is going. A score moved to another student or piece writes two rows.
-- 3. A statement trigger on enrollment deletes a student's rows, and so a class's (fv_private.score_audit_gone, as
--    mark_audit_gone). The 2-year cleanup is already in fv_retention_cleanup.
-- 4. The read rule becomes fv_owns_enrollment(enrollment_id), for signed-in teachers only (as mark_audit's).
--
-- == What it does to existing rows ==
-- Fills the three new columns on every score_audit row (about 3,500 on Dec 16) from its score. No value changes,
-- no row is deleted. Then the columns are made not null.
--
-- == What applying it accepts ==
-- A cleared score, and every score of a piece deleted for good, now leaves a row in score_audit, kept 2 years. No
-- screen shows it.
--
-- == The checks it makes first ==
-- PostgreSQL 17; every function it relies on and replaces is live's (md5 of pg_get_functiondef) or, on a second
-- run, this file's; the running role owns them. Its last step checks the functions, columns, triggers and policy.
--
-- == What it does not depend on ==
-- Collation, locale, time zone, version (17 only), search path (set here and in each function). ASCII only.
--
-- == Locks ==
-- score_audit is altered (its lock for the length of the fill, a few thousand rows). score's trigger is replaced:
-- score's lock for an instant. enrollment gains a trigger: its lock for an instant. A 5 s lock timeout.
--
-- == How to apply ==
-- After 2026121702. Tested on a throwaway PostgreSQL 17, ICU en-US (local-test/sections/2026-12-17-recently-deleted.md).
--   0. local-test/recently-deleted-live-precheck.sql, read-only. Expected: no rows.
--   1. This whole file as one migration named score_history_stands_alone.
--   2. Then 2026121711 to 16, in order, each its own migration.
--   3. local-test/recently-deleted-live-postcheck.sql. Every row ok.
-- Undo: local-test/recently-deleted-10-undo.sql (the history of scores deleted since is deleted with it).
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
    _me   oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    -- Relied on, as live has them (or as the file before this one leaves them).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relies
            ('fv_private.same_teacher()', '81cd77e2e122e6b12562a3ff412871f0'),
            ('public.fv_owns_enrollment(uuid)', '728526648388367393162be706f7f9ea'),
            ('fv_private.mark_audit_gone()', 'e80eb0d226991013dfbc969b5a94c5b5')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- Each one this file replaces: live's (first run) or this file's (a second run), owned by the role running this.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('fv_private.score_audit_row()', 'f52a6421688de78830673b53ff7eb69f', 'fv_private.score_audit_row()', '0c033a3f6572c5b71b4352e777de0240')
            -- FINGERPRINTS-END
        ) as v(before_sig, before_md5, after_sig, after_md5)
    loop
        if md5(pg_get_functiondef(to_regprocedure(_f.before_sig))) is distinct from _f.before_md5
           and md5(pg_get_functiondef(to_regprocedure(_f.after_sig))) is distinct from _f.after_md5 then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.',
                _f.before_sig, coalesce(md5(pg_get_functiondef(to_regprocedure(_f.before_sig))), 'absent'), _f.before_md5;
        end if;
        if _f.before_sig <> _f.after_sig and to_regprocedure(_f.before_sig) is not null and to_regprocedure(_f.after_sig) is not null then
            raise exception 'both % and % are there. Nothing was changed.', _f.before_sig, _f.after_sig;
        end if;
        if exists (select 1 from pg_proc where oid in (to_regprocedure(_f.before_sig), to_regprocedure(_f.after_sig)) and proowner <> _me) then
            raise exception 'Run this as the owner of % (% is not). Nothing was changed.', _f.before_sig, current_user;
        end if;
    end loop;
end
$guard$;

-- == 2. The three columns, filled from each row's score ==
alter table public.score_audit add column if not exists enrollment_id uuid;
alter table public.score_audit add column if not exists assessment_id uuid;
alter table public.score_audit add column if not exists course_id uuid;
update public.score_audit h
   set enrollment_id = s.enrollment_id, assessment_id = s.assessment_id, course_id = s.course_id
  from public.score s
 where s.id = h.score_id and h.enrollment_id is null;
-- Every row had its score (the key cascaded): none is left empty. A row that were would stop the file here.
alter table public.score_audit alter column enrollment_id set not null;
alter table public.score_audit alter column assessment_id set not null;
alter table public.score_audit alter column course_id set not null;

-- == 3. The score is no longer its owner ==
alter table public.score_audit drop constraint if exists score_audit_score_id_fkey;
alter table public.score_audit alter column score_id drop not null;
create index if not exists score_audit_cell_idx on public.score_audit (enrollment_id, assessment_id, changed_at desc);
drop trigger if exists same_teacher on public.score_audit;
create trigger same_teacher before insert or update of score_id, enrollment_id, assessment_id, changed_by on public.score_audit
    for each row execute function fv_private.same_teacher('score_id:score', 'enrollment_id:enrollment', 'assessment_id:assessment', 'changed_by:teacher');
drop policy if exists score_audit_read on public.score_audit;
create policy score_audit_read on public.score_audit for select to authenticated
    using (public.fv_owns_enrollment(enrollment_id));

-- == 4. A deleted score is logged ==
CREATE OR REPLACE FUNCTION fv_private.score_audit_row()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _by uuid := (select auth.uid());
begin
    -- OLD is null for an insert and NEW for a delete (2026121710).
    if tg_op = 'UPDATE' and (old.enrollment_id, old.assessment_id) is distinct from (new.enrollment_id, new.assessment_id) then
        -- A move: the old cell is cleared and the new one set, at the same changed_at.
        if old.value is not null or old.status is not null then
            insert into score_audit (score_id, enrollment_id, assessment_id, course_id, changed_by, old_value, new_value, old_status, new_status)
            values (old.id, old.enrollment_id, old.assessment_id, old.course_id, _by, old.value, null, old.status, null);
        end if;
        if new.value is not null or new.status is not null then
            insert into score_audit (score_id, enrollment_id, assessment_id, course_id, changed_by, old_value, new_value, old_status, new_status)
            values (new.id, new.enrollment_id, new.assessment_id, new.course_id, _by, null, new.value, null, new.status);
        end if;
        return null;
    end if;
    if old.value is not distinct from new.value and old.status is not distinct from new.status then
        return null;
    end if;
    -- The cascade from deleting the student or the class: the history goes with them. (A score cleared, or one of a
    -- piece deleted for good, is logged: its history is kept.) Plain reads: they lock nothing.
    if tg_op = 'DELETE' and not (exists (select 1 from enrollment where id = old.enrollment_id)
                                 and exists (select 1 from course where id = old.course_id)) then
        return null;
    end if;
    insert into score_audit (score_id, enrollment_id, assessment_id, course_id, changed_by, old_value, new_value, old_status, new_status)
    values (coalesce(new.id, old.id), coalesce(new.enrollment_id, old.enrollment_id), coalesce(new.assessment_id, old.assessment_id),
            coalesce(new.course_id, old.course_id), _by, old.value, new.value, old.status, new.status);
    return null;
end;
$function$;

drop trigger if exists grade_audit on public.score;
create trigger grade_audit after insert or update or delete on public.score
    for each row execute function fv_private.score_audit_row();

-- == 5. The history goes with its student, so with its class ==
CREATE OR REPLACE FUNCTION fv_private.score_audit_gone()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    -- As mark_audit_gone. A piece deleted for good keeps its history (2 years); a student's goes with them.
    delete from score_audit h using old_rows o where h.enrollment_id = o.id;
    return null;
end;
$function$;
revoke all on function fv_private.score_audit_gone() from public, anon, authenticated, service_role;
drop trigger if exists score_audit_gone on public.enrollment;
create trigger score_audit_gone after delete on public.enrollment
    referencing old table as old_rows
    for each statement execute function fv_private.score_audit_gone();

-- == The last check: everything as written ==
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
            ('fv_private.score_audit_row()', '0c033a3f6572c5b71b4352e777de0240', '', ''),
            ('fv_private.score_audit_gone()', '3173dcd8c9e0caba1eb502ece60a4354', '', '')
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
                 where p.oid = to_regprocedure(_f.fn) and a.grantee <> p.proowner
                   -- the edge function's login has its grants on live, and CREATE OR REPLACE keeps them
                   and a.grantee is distinct from to_regrole('fv_student_submit')) x;
        if coalesce(_got, '') is distinct from _f.may then
            _bad := _bad || format('grant: %s may be run by %s, not %s', _f.fn, coalesce(_got, 'its owner only'), _f.may);
        end if;
    end loop;
    if (select count(*) from pg_attribute where attrelid = 'public.score_audit'::regclass and not attisdropped
           and attname in ('enrollment_id', 'assessment_id', 'course_id')) <> 3 then
        _bad := _bad || 'a new column is missing'::text;
    end if;
    if exists (select 1 from pg_constraint where conname = 'score_audit_score_id_fkey') then
        _bad := _bad || 'the key to score is still there'::text;
    end if;
    if (select count(*) from pg_trigger where tgname in ('score_audit_gone', 'grade_audit') and not tgisinternal
           and (tgname <> 'grade_audit' or tgtype & 8 = 8)) <> 2 then
        _bad := _bad || 'a trigger is missing'::text;
    end if;
    if (select count(*) from pg_policy where polrelid = 'public.score_audit'::regclass and polcmd = 'r'
           and pg_get_expr(polqual, polrelid) like '%fv_owns_enrollment(enrollment_id)%') <> 1 then
        _bad := _bad || 'the read rule is not the student''s'::text;
    end if;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

commit;
