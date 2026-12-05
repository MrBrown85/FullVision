-- Quiz notes wait for Return (2026-12-05). Applied to live Dec 5 2026.
-- Slice G7 of the Quiz Answers Board build (docs/plans/quiz-board-build-plan.md). Colin, Dec 5 2026: "yes, comments
-- wait for Return." Follows 2026120501_quiz_overrides.sql (G1) and DECISIONS, "A Note for the Report waits with its
-- grade": in a class that holds grades until Return, a note shows to the student only as of the last return, as the
-- grade does.
--
-- == What broke, and why this file ==
-- G1's student_submit.quiz_result sends the For the Student note on each answer as it is in the database now. In a
-- class that holds grades (course.return_grades = 'on_return' with the student page on), the score and the marking
-- wait for Return (the function already requires the confirmed marking to be at or before the last return), but a
-- note written after the return would reach the student at once, with the old grade. Where grades are not held,
-- nothing changes: the note shows once the quiz is returned.
--
-- == What it changes ==
-- student_submit.quiz_result, patched in place behind its md5 (G1's after: 4c24cd84522f1dcf9ddb3bfa1c599806), one
-- exact edit: a note is sent only if the class does not hold grades, or the note was last written at or before the
-- student's last return (grade_return.returned_at, the _at the function already reads).
--
-- == The design, and what it gives up ==
-- No column, table or trigger is added. quiz_review.updated_at, which every write to a row sets, is the note's age.
-- Two consequences, both on the safe side (a note waits, never shows early):
--   - A note written or changed after the last return is not sent until the next return; the student sees no note
--     meanwhile, not the earlier version. Keeping the earlier version needs a second copy of each note taken at each
--     return (a column on quiz_review set by the return, or a history table): a change to the return code and to
--     note_quiz_answer, much larger than this file, so it is not built.
--   - A points change on an answer (review_quiz_answer) also sets updated_at, so it holds that answer's older note
--     until the next return too. The same change moves a returned student's score, which already sends them back to
--     "to return" and hides the whole result until it is re-returned; only a change that leaves the score where it
--     was shows the difference.
--
-- == What it does to existing rows ==
-- Nothing is written. Notes exist on live only from the day G2 ships the card; until student-submit is deployed
-- with G1's route no student sees one at all. Counts on live before the apply: the pre-check's count rows.
--
-- == What applying it accepts ==
-- The database is the only side that decides: student-submit passes note through, so no deploy is needed for this
-- file. Applying it before the card exists changes nothing anyone can see.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; the running role owns quiz_result; _grade_return_holds
-- is the one it was tested against (md5 of pg_get_functiondef, public on the search path); quiz_result is live's or,
-- on a second run, as this file leaves it; quiz_review has G1's columns. Its last step checks everything came out as
-- written.
--
-- == What it does not depend on ==
-- Collation, locale, time zone (the two times are compared as timestamps), version (guarded), search path (the file
-- sets its own and the function pins its own), or the applying role (ownership is checked). No backslash and no
-- non-ASCII character is in the file.
--
-- == Locks ==
-- create or replace function takes a short lock on quiz_result. A student's read in flight is waited for up to five
-- seconds; past that the file stops with "lock timeout" and nothing is applied: run it again.
--
-- == How to apply ==
-- Only on the owner's OK, after G1's file (2026120501) and G2's. Tested on a throwaway PostgreSQL 17, ICU en-US and
-- C (local-test/sections/2026-12-05-quiz-notes-wait.md).
--   0. local-test/quiz-notes-wait-live-fingerprints.sql, read-only. Expected: no rows.
--   1. local-test/quiz-notes-wait-live-precheck.sql, read-only. Expected: only the count rows.
--   2. This whole file as one migration named quiz_notes_wait.
--   3. local-test/quiz-notes-wait-live-postcheck.sql. Every row ok.
--   4. migrations/baseline/ in this pull request is as live will be after the apply.
-- Undo: local-test/quiz-notes-wait-undo.sql puts quiz_result back word for word; no row is touched.
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $guard$
declare
    _md5 text;
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    if (select proowner from pg_proc where oid = to_regprocedure('student_submit.quiz_result(text,uuid,uuid,text)'))
           is distinct from (select oid from pg_roles where rolname = current_user) then
        raise exception 'Run this as the owner of student_submit.quiz_result (% is not). Nothing was changed.', current_user;
    end if;
    _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure('public._grade_return_holds(uuid)'))), 'absent');
    if _md5 <> '51d6525109333424405e826bbc303b90' then
        raise exception 'public._grade_return_holds(uuid) is not the definition this migration was tested against (found %). Nothing was changed.', _md5;
    end if;
    _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure('student_submit.quiz_result(text,uuid,uuid,text)'))), 'absent');
    if _md5 not in ('4c24cd84522f1dcf9ddb3bfa1c599806', 'cc857da0800cce5904b570e291db03a4') then
        raise exception 'student_submit.quiz_result(text,uuid,uuid,text) is not the definition this migration was written against (found %, expected 4c24cd84522f1dcf9ddb3bfa1c599806). Nothing was changed.', _md5;
    end if;
    if (select string_agg(attname || ' ' || format_type(atttypid, atttypmod) || case when attnotnull then ' not null' else '' end, ', ' order by attnum)
          from pg_attribute where attrelid = to_regclass('public.quiz_review') and attnum > 0 and not attisdropped)
       is distinct from 'attempt_id uuid not null, question_id uuid not null, assessment_id uuid not null, reason text, points numeric, note text, note_only_me boolean not null, updated_at timestamp with time zone not null' then
        raise exception 'public.quiz_review does not have the columns this file was written against. Nothing was changed.';
    end if;
end
$guard$;

-- == The one edit ==
-- Exact text, found once, or the migration stops and nothing is changed. Already as this file leaves it (a second
-- run): skipped. create or replace keeps the function's owner and grants.
do $migration$
declare
  _fn   text := 'student_submit.quiz_result(text,uuid,uuid,text)';
  _find text := $a$                                                            and not v.note_only_me))$a$;
  _with text := $a$                                                            and not v.note_only_me
                                                            -- 2026120503: where grades wait for Return, a note waits too.
                                                            and (v.updated_at <= _at or not public._grade_return_holds(p_enrollment_id))))$a$;
  _def  text := pg_get_functiondef(_fn::regprocedure);
  _hits int;
begin
  if (length(_def) - length(replace(_def, _with, ''))) / length(_with) = 1 then
    return;
  end if;
  _hits := (length(_def) - length(replace(_def, _find, ''))) / length(_find);
  if _hits <> 1 then
    raise exception '% has % matches for the text to change, expected 1. Nothing was changed.', _fn, _hits;
  end if;
  execute replace(_def, _find, _with);
end
$migration$;

-- == Everything is as the header says ==
do $final$
declare
    _bad text[] := '{}';
begin
    if md5(pg_get_functiondef(to_regprocedure('student_submit.quiz_result(text,uuid,uuid,text)'))) <> 'cc857da0800cce5904b570e291db03a4' then
        _bad := _bad || 'quiz_result is not as tested'::text;
    end if;
    if not has_function_privilege('service_role', 'student_submit.quiz_result(text,uuid,uuid,text)', 'execute')
       or has_function_privilege('anon', 'student_submit.quiz_result(text,uuid,uuid,text)', 'execute')
       or has_function_privilege('authenticated', 'student_submit.quiz_result(text,uuid,uuid,text)', 'execute') then
        _bad := _bad || 'grant: quiz_result is not run by whom it was'::text;
    end if;
    if (select provolatile from pg_proc where oid = to_regprocedure('student_submit.quiz_result(text,uuid,uuid,text)')) <> 's' then
        _bad := _bad || 'quiz_result is no longer stable'::text;
    end if;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

commit;
