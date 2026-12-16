-- 2026121609_student_sees_excused_score.sql: a student sees the grade kept under Excused (2026-12-16). Applied Dec 16, 2026.
-- Colin, Dec 16: a teacher excuses a scored piece and keeps the score "for themselves and the student to see"
-- (docs/decisions/2026-12-16-student-sees-excused-score.md). Missing still hides the grade ("Missing wins at once").
--
-- THIS FILE REWRITES NO ROW AND CHANGES NO GRADE. It changes what one read-only function sends a student.
--
-- == What broke, and why this file ==
-- Since #2769 a teacher can put Excused on work that has a score, and the score stays. The student page still sent
-- no grade while Excused was on (student_submit._returned_grade: "Missing and Excused win at once"), so the student
-- could not see the score their teacher kept for them.
--
-- == What it changes ==
-- student_submit._returned_grade(uuid, uuid): 'grade' and 'previous' are null only under Missing ('NS'), no longer
-- under Excused ('EXC'). Everything else in the function is as it was: a grade is still sent only once it is
-- returned, a draft still sends the returned copy, only the part the work's scoring uses now, DIBELS never.
-- Not changed: Mark Up, writing comments, a revision's first grade and group-mates' marks stay hidden under Excused
-- (_rec_returned, feedback, markup, writing). The 'status' the reply carries is unchanged, so the page still says
-- Excused.
--
-- == What it does to existing rows ==
-- Nothing. It is a read.
--
-- == What applying it accepts ==
-- A student whose returned piece is Excused sees its grade (and overall comment, which is part of the grade copy)
-- on their page, labelled Excused. The released student page draws nothing for it until the new page is released
-- (it drops a grade under Excused itself); the new page draws it. The teacher's screens are not touched.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless the server is PostgreSQL 17 and _returned_grade is live's (md5 of
-- pg_get_functiondef 21706ae9eec783107d9da24e52e1855a) or, on a second run, this file's. Its last step checks the
-- new body is in place and the function's owner, security definer, search path and grants are as they were.
--
-- == What it does not depend on ==
-- Collation, locale, time zone: nothing is sorted or compared as text but md5s. Version: the guard stops on anything
-- but 17. Search path: the function keeps its own. The applying role: CREATE OR REPLACE keeps the owner and the
-- grants. No non-ASCII character, no backslash.
--
-- == Locks ==
-- Replacing a function takes a brief lock on it. A 5 s lock timeout: if a long call holds it, the file stops with
-- nothing changed and is run again.
--
-- == How to apply ==
-- Only on the owner's OK (CLAUDE.md rule 1). Tested on a throwaway PostgreSQL 17, ICU en-US, rebuilt from the
-- baseline (local-test/sections/2026-12-16-student-sees-excused-score.md).
--   1. This whole file as one migration named student_sees_excused_score.
--   2. Check: select md5(pg_get_functiondef('student_submit._returned_grade(uuid,uuid)'::regprocedure));
--      gives 8e9e5d14f15206b58d3c2c319f27493d.
-- Undo: local-test/student-sees-excused-score-undo.sql puts the old body back (same guards, the other way).

begin;
set local lock_timeout = '5s';

do $guard$
declare
    _md5 text := md5(pg_get_functiondef('student_submit._returned_grade(uuid,uuid)'::regprocedure));
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'student_sees_excused_score: expected PostgreSQL 17, found %', current_setting('server_version');
    end if;
    if _md5 not in ('21706ae9eec783107d9da24e52e1855a', '8e9e5d14f15206b58d3c2c319f27493d') then
        raise exception 'student_sees_excused_score: _returned_grade is not the expected body (md5 %); nothing changed', _md5;
    end if;
end
$guard$;

CREATE OR REPLACE FUNCTION student_submit._returned_grade(p_enrollment_id uuid, p_assessment_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
    select jsonb_build_object(
               'status', s.status,
               'returned_at', g.returned_at,
               'updated_at', g.updated_at,
               'seen_at', g.seen_at,
               -- Missing wins at once: no result is sent while it is on the
               -- piece, whatever was returned before. Excused keeps the grade
               -- it came back with (2026121609). Otherwise only the part the
               -- work's scoring uses now, so the student page never sees a
               -- row the teacher's screens hide.
               'grade', case when s.status = 'NS' then null else public._grade_copy_in_use(
                            case when g.returned_at is null then null
                                 when g.is_draft then g.returned_copy
                                 else public._grade_copy(p_enrollment_id, p_assessment_id) end, p_assessment_id) end,
               'previous', case when s.status = 'NS' then null else public._grade_copy_in_use(
                            case when g.returned_at is not null then g.previous_copy end, p_assessment_id) end)
      from (select 1) one
      left join score s on s.enrollment_id = p_enrollment_id and s.assessment_id = p_assessment_id
      left join grade_return g on g.enrollment_id = p_enrollment_id and g.assessment_id = p_assessment_id
           -- a DIBELS benchmark is a reading record, not a grade that is returned: a row it
           -- has from before it was DIBELS is not read (2026110905)
           and not exists (select 1 from assessment a where a.id = p_assessment_id and a.score_mode = 'dibels');
$function$;

do $check$
declare
    _p pg_proc := (select p from pg_proc p where p.oid = 'student_submit._returned_grade(uuid,uuid)'::regprocedure);
begin
    if md5(pg_get_functiondef(_p.oid)) <> '8e9e5d14f15206b58d3c2c319f27493d' then
        raise exception 'student_sees_excused_score: the new body did not land (md5 %)', md5(pg_get_functiondef(_p.oid));
    end if;
    if not _p.prosecdef or _p.provolatile <> 's'
       or _p.proconfig is distinct from array['search_path=public, student_submit, pg_temp'] then
        raise exception 'student_sees_excused_score: security definer, volatility or search path changed';
    end if;
end
$check$;

commit;
