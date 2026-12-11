-- Undo of ../2026121005_mark_audit.sql: the full removal. DELETES every mark_audit row (the table goes).
--
-- Drops the four triggers (mark_audit on the three mark tables, mark_audit_gone on enrollment), the two
-- fv_private functions and public.mark_audit with its rows, and puts fv_retention_cleanup back byte for byte (its
-- comment's arrow is the one non-ASCII character, as live has it). Saves then behave exactly as before the file.
-- To stop the history and keep it instead, mark-audit-fast-stop.sql.
-- RUN mark-audit-fast-stop.sql FIRST, then this. With the history on and saves going, this file can deadlock with
-- them (it locks the mark tables and mark_audit in an order a save does not): in the second review one of four undos
-- under load stopped with "deadlock detected" and cancelled 5 saves; the fast stop was clean 4 of 4, and after it no
-- save touches mark_audit.
-- Locks: DROP TRIGGER and DROP TABLE take ACCESS EXCLUSIVE on rubric_score, tag_score, rubric_check_score, enrollment
-- and mark_audit. While it waits for one, reads of that table queue behind it too, so its lock timeout is
-- 2 s: with a transaction open on any of them it stops with nothing changed, and can be run again.
-- Stops with nothing changed unless each function is as the file left it, or as this undo leaves it (safe to run
-- twice). Run as the owner of the tables and functions.
begin;

set local lock_timeout = '2s';
set local search_path = public, pg_temp;

do $guard$
declare
    _f   record;
    _md5 text;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo
            ('public.fv_retention_cleanup()', '3c196d813950a92e1838e4de40f87887', 'a8da46d6664ba5956f4215ba3b2ada39'),
            ('fv_private.mark_audit_row()', '0a7ae6efd8df67ddc1fafaa05e1d3e93', 'absent'),
            ('fv_private.mark_audit_gone()', 'e80eb0d226991013dfbc969b5a94c5b5', 'absent')
            -- FINGERPRINTS-END
        ) as v(fn, applied, undone)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.applied and _md5 <> _f.undone then
            raise exception '% is not as 2026121005 left it (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.applied;
        end if;
    end loop;
end
$guard$;

drop trigger if exists mark_audit on public.rubric_score;
drop trigger if exists mark_audit on public.tag_score;
drop trigger if exists mark_audit on public.rubric_check_score;
drop trigger if exists mark_audit_gone on public.enrollment;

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
begin
    -- Hard-delete teachers whose soft-delete passed the 30-day grace window.
    -- Cascades: teacher → student/enrollment/score/observation/term_rating/etc.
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

    return jsonb_build_object(
        'teachers_purged',     _teachers_purged,
        'courses_purged',      _courses_purged,
        'students_purged',     _students_purged,
        'score_audit_purged',  _score_audit_purged,
        'term_rating_audit_purged', _tr_audit_purged,
        'ran_at', now()
    );
end; $function$;

drop function if exists fv_private.mark_audit_row();
drop function if exists fv_private.mark_audit_gone();
drop table if exists public.mark_audit;

commit;
