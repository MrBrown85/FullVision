-- A note changed after Return needs Return again (2026-12-05). NOT applied to live: Colin applies it after an
-- independent review. Slice G7b of the Quiz Answers Board build (docs/plans/quiz-board-build-plan.md), after
-- 2026120503 (notes wait for Return) and 2026120504 (own total in the copy).
--
-- == What broke, and why this file ==
-- 2026120503 made quiz_result send a For the Student note only if it was last written at or before the student's last
-- return, in a class that holds grades (course.return_grades = 'on_return' with the student page on). That is right,
-- but a note is not part of a grade's copy (_grade_copy), so writing or changing one after the Return made no draft:
-- grade_return said "returned", the teacher saw nothing to return, and the note waited for a Return nobody was
-- prompted to make. Colin, Dec 5: editing feedback after return makes it returnable again, as a changed grade does
-- (docs/decisions/2026-12-05-quiz-no-linked-blocks.md: "a changed grade goes back to to return").
--
-- == What "to return" is computed from ==
-- grade_return.is_draft for the student's cell (enrollment, assessment). _grade_return_on_change sets it when a score
-- table's copy changes; _grade_return_apply, in a class that holds grades, turns a returned cell into a draft and keeps
-- the copy the student has in returned_copy. The student page reads returned_copy while a draft waits, and a Return
-- (_grade_return_one) sends the working copy and sets returned_at.
--
-- == What it changes ==
-- public.note_quiz_answer, patched in place behind its live md5, one exact edit: before it writes the note, if the
-- note the student would see (the note when it is not Only Me, else none) is about to change, and the class holds
-- grades, and the cell is returned (not a draft, returned_at set, a working copy), the cell becomes a draft with
-- returned_copy = working_copy. That is the same row change _grade_return_apply makes for a changed grade. An Only Me
-- note changes nothing; a note not changed changes nothing; a cell already a draft, never returned, or in a class that
-- returns every save at once changes nothing. After the next Return, returned_at is later than the note's updated_at,
-- so quiz_result (2026120503) sends it. No function is added; no trigger, column, signature, owner or grant changes.
--
-- == What it gives up ==
-- A note put back as it was does not take the draft off: the teacher returns a copy the same as the one the student
-- has (the student page shows it as Updated with nothing different). The note is not in the copy, so the server
-- cannot tell. Nothing waits that should not.
--
-- == What it does to existing rows ==
-- Nothing is written. Notes exist on live only from the day the quiz card ships; the pre-check counts the For the
-- Student notes and those that would make a draft if written again.
--
-- == What applying it accepts ==
-- No deploy: the teacher app already writes through note_quiz_answer. The released app does not know the grade needs
-- Return until it reads grade_return again (it does on its next sync).
--
-- == The checks it makes first ==
-- PostgreSQL 17; the running role owns note_quiz_answer; _grade_return_holds is the one tested against; note_quiz_answer
-- is live's or, on a second run, as this file leaves it; grade_return has the columns used. Its last step checks
-- everything came out as written.
--
-- == What it does not depend on ==
-- Collation, locale, time zone, version (guarded), search path (the file sets its own and the function pins its own),
-- the applying role (ownership is checked). No backslash and no non-ASCII character is in the file.
--
-- == Locks ==
-- create or replace takes a short lock on note_quiz_answer. A call in flight is waited for up to five seconds; past
-- that the file stops with "lock timeout" and nothing is applied: run it again.
--
-- == How to apply ==
-- Only on the owner's OK, after 2026120503. Tested on a throwaway PostgreSQL 17, ICU en-US and C
-- (local-test/sections/2026-12-05-quiz-note-needs-return.md).
--   0. local-test/quiz-note-needs-return-live-fingerprints.sql, read-only. Expected: no rows.
--   1. local-test/quiz-note-needs-return-live-precheck.sql, read-only. Expected: only the count rows.
--   2. This whole file as one migration named quiz_note_needs_return.
--   3. local-test/quiz-note-needs-return-live-postcheck.sql. Every row ok.
--   4. migrations/baseline/ in this pull request is as live will be after the apply.
-- Undo: local-test/quiz-note-needs-return-undo.sql puts note_quiz_answer back word for word; no row is touched.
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
    if (select proowner from pg_proc where oid = to_regprocedure('public.note_quiz_answer(uuid,uuid,text,boolean,uuid)'))
           is distinct from (select oid from pg_roles where rolname = current_user) then
        raise exception 'Run this as the owner of public.note_quiz_answer (% is not). Nothing was changed.', current_user;
    end if;
    _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure('public._grade_return_holds(uuid)'))), 'absent');
    if _md5 <> '51d6525109333424405e826bbc303b90' then
        raise exception 'public._grade_return_holds(uuid) is not the definition this migration was tested against (found %). Nothing was changed.', _md5;
    end if;
    _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure('public.note_quiz_answer(uuid,uuid,text,boolean,uuid)'))), 'absent');
    if _md5 not in ('4fa22174eb40a48a0630e1b2f05f662a', '3c58d43e878481c65c64ec27b61b1ec1') then
        raise exception 'public.note_quiz_answer(uuid,uuid,text,boolean,uuid) is not the definition this migration was written against (found %, expected 4fa22174eb40a48a0630e1b2f05f662a). Nothing was changed.', _md5;
    end if;
    if (select count(*) from pg_attribute where attrelid = to_regclass('public.grade_return') and not attisdropped
           and attname in ('enrollment_id', 'assessment_id', 'is_draft', 'returned_at', 'returned_copy', 'working_copy')) <> 6 then
        raise exception 'public.grade_return does not have the columns this file was written against. Nothing was changed.';
    end if;
end
$guard$;

-- == The one edit ==
-- Exact text, found once, or the migration stops and nothing is changed. Already as this file leaves it (a second
-- run): skipped. create or replace keeps the function's owner and grants.
do $migration$
declare
  _fn   text := 'public.note_quiz_answer(uuid,uuid,text,boolean,uuid)';
  _find text := $a$    if _note is null then
        -- No note: the row goes unless it holds a reason, which stays.$a$;
  _with text := $a$    -- 2026120505: a For the Student note changed after Return makes the grade need Return again (a draft that keeps
    -- the copy the student has), where grades wait for Return. Only Me, or no change to what the student sees, does not.
    update grade_return g set is_draft = true, returned_copy = g.working_copy
     where g.assessment_id = _t.assessment_id
       and g.enrollment_id = (select a.enrollment_id from quiz_attempt a where a.id = p_attempt_id)
       and not g.is_draft and g.returned_at is not null and g.working_copy is not null
       and _grade_return_holds(g.enrollment_id)
       and (select case when not v.note_only_me then v.note end from quiz_review v
             where v.attempt_id = p_attempt_id and v.question_id = p_question_id)
           is distinct from case when p_only_me then null else _note end;
    if _note is null then
        -- No note: the row goes unless it holds a reason, which stays.$a$;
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
    _fn  constant text := 'public.note_quiz_answer(uuid,uuid,text,boolean,uuid)';
begin
    if md5(pg_get_functiondef(to_regprocedure(_fn))) <> '3c58d43e878481c65c64ec27b61b1ec1' then
        _bad := _bad || 'note_quiz_answer is not as tested'::text;
    end if;
    if has_function_privilege('anon', _fn, 'execute') or not has_function_privilege('authenticated', _fn, 'execute') then
        _bad := _bad || 'grant: note_quiz_answer is not run by whom it was'::text;
    end if;
    if (select provolatile from pg_proc where oid = to_regprocedure(_fn)) <> 'v' or not (select prosecdef from pg_proc where oid = to_regprocedure(_fn)) then
        _bad := _bad || 'note_quiz_answer is no longer volatile and security definer'::text;
    end if;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

commit;
