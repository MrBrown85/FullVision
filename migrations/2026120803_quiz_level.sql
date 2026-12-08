-- Quiz T8, Text Assessed by Level: a level on a confirmed answer, and the student sees it once returned (2026-12-08).
-- Not applied when this was written. Slice T8 of the Quiz Answers Board build (docs/plans/quiz-board-build-plan.md,
-- Stage 4); the rules: docs/decisions/2026-12-08-quiz-text-by-level.md. Rehearsal:
-- local-test/sections/2026-12-08-quiz-level.md.
--
-- THIS FILE CHANGES NO ROW AND NO GRADE. It patches two functions in place, one exact edit at a time.
--
-- == What broke, and why this file ==
-- 2026120506 gave a Text question assessed by level its place: the four descriptors (quiz_question.body.levels) and
-- the teacher's level on an answer (quiz_answer.given_level, level_quiz_answer). shared/calc.js marks such an answer
-- with its level, and Confirm stores that marking (quiz_attempt.marked). But confirm_quiz takes a question's marking
-- only as {earned, result}, with result right, partly, wrong, waiting or out, so a marking that names a level is
-- refused and the quiz cannot be confirmed; and quiz_result sends the student only each question's result, so a
-- returned answer could never show its level.
--
-- == What it changes ==
--   public.confirm_quiz              a question's marking may also be {earned: 0, result: 'level', level: 1 to 4}, on a
--                                    Text question with descriptors (body.levels) only. A level goes with result
--                                    level, and result level with a level. Every other marking is checked as before.
--                                    Its locks are not touched: the same rows, in the same order.
--   student_submit.quiz_result       a question's level comes with its result, from the marking in the grade's copy
--                                    (the returned copy while a draft waits), so a level waits for Return as the
--                                    grade does. Only where the quiz shows which were right (shows right or answers),
--                                    and only on a question whose marking has one. Nothing else in the reply changes.
-- Their owners and grants stay (create or replace). The edge function in the same pull request passes level on.
--
-- == What it does not change ==
-- No row: no try, marking, answer, score or copy. No grade: a level-assessed question is worth no points, so a
-- quiz's earned and possible are as before, and the levels a competency is given are written by the teacher's
-- Confirm as ordinary scores (shared/grader.js), as now. A marking with no level (every one live has) is checked and
-- sent exactly as before. level_quiz_answer, _grade_copy and the Writes Later wait are not touched.
--
-- == What applying it accepts ==
-- Nothing a student or teacher sees changes until the quizTypes build switch is on and a teacher sets a Text
-- question to Assessed By Level: no question has descriptors yet (the pre-check counts them).
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; the running role owns both functions; each is
-- the one live has (or, on a second run, as this file leaves it) and the only one of its name; each edit's text is
-- found exactly once. Its last step checks both came out as written and that no visitor may run either, no teacher
-- quiz_result.
--
-- == What it does not depend on ==
-- Collation, locale, time zone and search path: the edits compare jsonb and text with = only (no sort, no pattern,
-- no case folding); each function keeps its own search_path. The applying role: its ownership is checked; no grant
-- changes. Version: the guard stops on anything but 17. No backslash and no non-ASCII character is in the file.
--
-- == Locks ==
-- None on a table. Each function is replaced in a moment; a Confirm or a quiz opened in flight finishes first.
--
-- == How to apply ==
-- Only on the owner's OK. Tested on a throwaway PostgreSQL 17, ICU en-US and C.
--   0. local-test/quiz-level-live-precheck.sql, read-only. Expected: only the count row.
--   1. This whole file as one migration named quiz_level.
--   2. local-test/quiz-level-live-postcheck.sql. Every row ok.
--   3. migrations/baseline/ in this pull request is as live will be after the apply.
--   4. Deploy student-submit from this pull request (it passes level on).
-- The app in this pull request must not turn quizTypes on before step 1: until then a Confirm that names a level is
-- refused. Undo: local-test/quiz-level-undo.sql.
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
    if exists (select 1 from pg_proc p
                where p.oid in (to_regprocedure('public.confirm_quiz(uuid,jsonb,uuid)'),
                                to_regprocedure('student_submit.quiz_result(text,uuid,uuid,text)'))
                  and p.proowner is distinct from _me) then
        raise exception 'Run this as the owner of confirm_quiz and quiz_result (% is not). Nothing was changed.', current_user;
    end if;
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('public.confirm_quiz(uuid,jsonb,uuid)', '33a12ff2fb7aedb0174eb78a951365ce', '332a220a1e9b58ea2968b6ca7879438a'),
            ('student_submit.quiz_result(text,uuid,uuid,text)', 'b6a161785de01b03a86f9fbc8b5a2df8', 'de08171506b08e15efb7b72a81a002fe')
            -- FINGERPRINTS-END
        ) as v(fn, before, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.before and _md5 <> _f.becomes then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.before;
        end if;
    end loop;
    if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where (n.nspname = 'public' and p.proname = 'confirm_quiz')
            or (n.nspname = 'student_submit' and p.proname = 'quiz_result')) <> 2 then
        raise exception 'confirm_quiz or quiz_result is not one function. Nothing was changed.';
    end if;
end
$guard$;

-- == 2. The two functions, one exact edit at a time ==
-- Each edit's text must be found exactly once in the live definition, or the file stops and nothing is changed. An
-- edit already as this file leaves it (a second run) is skipped. create or replace keeps each owner and grants.
do $patch$
declare
  _edits text[][] := array[
    -- function, text to find, replacement
    array['public.confirm_quiz(uuid,jsonb,uuid)',
          $a$                                         when jsonb_typeof(v) <> 'object' or v - 'earned' - 'result' <> '{}'::jsonb then true
                                         when jsonb_typeof(v->'earned') is distinct from 'number' or v->>'result' is null
                                              or v->>'result' not in ('right', 'partly', 'wrong', 'waiting', 'out') then true$a$,
          $a$                                         when jsonb_typeof(v) <> 'object' or v - 'earned' - 'result' - 'level' <> '{}'::jsonb then true
                                         when jsonb_typeof(v->'earned') is distinct from 'number' or v->>'result' is null
                                              or v->>'result' not in ('right', 'partly', 'wrong', 'waiting', 'out', 'level') then true
                                         -- 2026120803: a Text answer assessed by level: its level, 1 to 4, with result
                                         -- level and earned 0, on a Text question with descriptors only; a level
                                         -- goes with result level and result level with a level.
                                         when v->>'result' = 'level' or v ? 'level' then
                                              not coalesce(v->>'result' = 'level' and (v->>'earned')::numeric = 0
                                                   and jsonb_typeof(v->'level') = 'number' and v->>'level' in ('1', '2', '3', '4')
                                                   and exists (select 1 from quiz_question q where q.id = k::uuid and q.kind = 'text'
                                                                 and jsonb_typeof(q.body->'levels') = 'array'), false)$a$],
    array['public.confirm_quiz(uuid,jsonb,uuid)',
          $a$                _bad := 'Each question is one of this quiz''s, with earned (0 to 100) and result (right, partly, wrong or waiting, or out with earned 0).';$a$,
          $a$                _bad := 'Each question is one of this quiz''s, with earned (0 to 100) and result (right, partly, wrong or waiting, or out with earned 0, or level with earned 0 and a level of 1 to 4 on a question assessed by level).';$a$],
    array['student_submit.quiz_result(text,uuid,uuid,text)',
          $a$                          || jsonb_build_object('note', _q->'notes'->(q.e->>'id'))$a$,
          $a$                          || jsonb_build_object('note', _q->'notes'->(q.e->>'id'))
                          -- 2026120803: the level a Text answer assessed by level was given, as the copy's marking has it.
                          || case when m.level is not null then jsonb_build_object('level', m.level) else '{}'::jsonb end$a$],
    array['student_submit.quiz_result(text,uuid,uuid,text)',
          $a$                 left join lateral (select x.v->'result' as result, true as marked$a$,
          $a$                 left join lateral (select x.v->'result' as result, x.v->'level' as level, true as marked$a$]
  ];
  _def  text;
  _new  text;
  _fn   text;
  _hits int;
  i     int;
begin
  for i in 1 .. array_length(_edits, 1) loop
    if _edits[i][1] is distinct from _fn then
      if _new <> _def then execute _new; end if;
      _fn := _edits[i][1];
      _def := pg_get_functiondef(to_regprocedure(_fn));
      _new := _def;
    end if;
    continue when position(_edits[i][3] in _new) > 0;   -- already as this file leaves it (a second run)
    _hits := (length(_new) - length(replace(_new, _edits[i][2], ''))) / length(_edits[i][2]);
    if _hits <> 1 then
      raise exception '% has % matches for the text to change, expected 1. Nothing was changed.', _fn, _hits;
    end if;
    _new := replace(_new, _edits[i][2], _edits[i][3]);
  end loop;
  if _new <> _def then execute _new; end if;
end
$patch$;

-- == 3. The last check: everything as written ==
do $final$
declare
    _f    record;
    _md5  text;
    _bad  text[] := '{}';
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN after
            ('public.confirm_quiz(uuid,jsonb,uuid)', '332a220a1e9b58ea2968b6ca7879438a'),
            ('student_submit.quiz_result(text,uuid,uuid,text)', 'de08171506b08e15efb7b72a81a002fe')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.becomes then
            _bad := _bad || format('%s has md5 %s, not %s', _f.fn, _md5, _f.becomes);
        end if;
        if has_function_privilege('anon', _f.fn, 'execute') then
            _bad := _bad || format('grant: %s may be run by a visitor', _f.fn);
        end if;
    end loop;
    if not has_function_privilege('authenticated', 'public.confirm_quiz(uuid,jsonb,uuid)', 'execute') then
        _bad := _bad || 'grant: a teacher may not run confirm_quiz'::text;
    end if;
    if has_function_privilege('authenticated', 'student_submit.quiz_result(text,uuid,uuid,text)', 'execute') then
        _bad := _bad || 'grant: a teacher may run quiz_result'::text;
    end if;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

commit;
