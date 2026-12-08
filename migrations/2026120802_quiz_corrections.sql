-- Corrections: a student fixes the answers they got wrong on a returned quiz (2026-12-08). NOT APPLIED. Slice H3 of
-- the Quiz Answers Board build (docs/plans/quiz-board-build-plan.md, Stage 3; decision
-- docs/decisions/2026-12-08-quiz-corrections.md). After 2026120801 (Writes Later): apply that one first.
--
-- THIS FILE DELETES NOTHING AND CHANGES NO EXISTING ROW. It adds two columns (empty: every quiz stays as it is), one
-- table (empty), one student function and one teacher function, and patches three functions in place.
--
-- == What it is for ==
-- With Corrections on (Quiz Settings, Corrections), a student whose quiz comes back with answers Not Right fixes them:
-- for each one they pick or type a new answer and may say What Went Wrong, then Send Fixes, once. Until they send, the
-- right answers stay hidden (call 7 of docs/decisions/2026-12-05-quiz-board-calls.md); after, they see them as the quiz
-- shows them. The teacher sees each fix in the quiz's card ("Half Back" or "Fix Not Right"); a right fix earns back
-- None, Half (the default, call 6) or All of the points missed. The points are worked out in shared/calc.js as a
-- suggestion only: no grade moves until the teacher presses Update and Return (or Update), as for any changed
-- suggestion. Nothing here works out or writes a grade.
--
-- == What it adds ==
--   public.quiz.corrections   null (off, every quiz now) or the Points Back: 'none', 'half' or 'all'. Written by
--                             save_quiz only, read by quiz_result through the quiz row and by the teacher's app
--                             through list_quiz (to_jsonb of the row, so list_quiz now carries "corrections": null
--                             and "fixes_closed_at": null for every quiz; the app that teachers run now reads only
--                             the settings it knows, by name).
--   public.quiz.fixes_closed_at   null, or when the teacher ended fixing for the quiz (Show Answers to Everyone).
--                             From then nothing more can be fixed and every student is given the right answers as the
--                             quiz shows them; the fixes already sent keep counting. Written by close_quiz_fixes only.
--   public.quiz_fix           (attempt_id, question_id) -> the student's fix: answer (a raw answer, as quiz_answer
--                             keeps one), why (What Went Wrong, or null) and sent_at. One row a fixed question of the
--                             try that was returned. Row security on, no policy, no grant: only quiz_fix (below) writes
--                             it, and quiz_result and list_quiz_tries read it. Gone with its try or its question.
--   student_submit.quiz_fix(p_session_token, p_enrollment_id, p_assessment_id, p_fixes, p_ip_hash)
--                             Send Fixes. p_fixes is [{question_id, answer, why?}], 1 to 100. It reads the returned
--                             view exactly as quiz_result gives it to this student, after its locks, and takes a fix
--                             only for a question that view offers (can_fix): the quiz returned to them with
--                             Corrections on and which were right shown, not waiting on a classmate (Writes Later),
--                             fixes not yet sent, fixing not ended, the question marked Not Right in the returned
--                             marking, of a kind the student page can take a fix for (a choice, True or False, a
--                             number or a Short Answer; never Text; the kinds Stage 4 adds come with their own
--                             slices), worth points, and marked by the key: not one the teacher decided for this
--                             student (Change Points, Count As Right, Doesn't Count, Points for This Answer at or
--                             above what it is worth), a Short Answer given points by hand, or a question Dropped or
--                             given Full Points for everyone. The same rule shared/calc.js's _quizFixed keeps, so a
--                             fix offered is a fix that can earn points back. Each answer is checked as quiz_save checks an answer of its kind. Once sent the
--                             fixes stand: the same call again answers ok with the first sent_at and writes nothing
--                             (safe to repeat; the edge function's retry and a double tap are the same). For the
--                             student-submit edge function only: service_role, and fv_student_submit where it exists.
--                             Errors: not_found (as quiz_result), not_fixable, bad_fixes, bad_answer (with question_id),
--                             too_many (the write limit quiz_save and quiz_send share).
--   public.close_quiz_fixes(p_assessment_id, p_idempotency_key)
--                             Show Answers to Everyone, the teacher's: sets fixes_closed_at once, on a quiz with
--                             Corrections on (else corrections_off); it is never cleared, so turning Corrections off
--                             and on again does not reopen fixing (a student may have seen the answers). The same call
--                             again, or the same key, answers when it was. Idempotent (fv_idem_check). Takes the piece (key
--                             share) and its quiz for update, as save_quiz does; no class lock (no grade moves).
--
-- == What it changes that exists ==
-- Each is one or more exact edits, behind its md5 (as live has it after 2026120801, or as this file leaves it):
--   public.save_quiz              p_quiz may carry corrections (null, none, half or all); left out, the quiz keeps what
--                                 it has, so the app teachers' browsers run now saves exactly as before.
--   public.list_quiz_tries        each try gains fixes: [{question_id, answer, why, sent_at}].
--   student_submit.quiz_result    with Corrections on and a quiz that shows which were right: corrections {back, sent,
--                                 closed},
--                                 and on each question can_fix and fix ({answer, why} once sent, else null). While a
--                                 question can still be fixed (fixes not sent, one or more Not Right), no question
--                                 carries answer, why or accepted, whatever the quiz shows. With Corrections off,
--                                 exactly as before.
-- The student-submit edge function gains the route quiz-fix and passes corrections, can_fix and fix on
-- (supabase/functions/student-submit/quiz-routes.ts); until it is deployed the student page reads a returned quiz as
-- before and offers no fixes. Deploy it after the apply.
--
-- == What it does to existing rows ==
-- Nothing. The columns start null (Corrections off, fixing not ended) on all 25 quizzes live has (2026-12-08), the
-- table starts empty,
-- and every function answers exactly as before for a quiz with Corrections off.
--
-- == What applying it accepts ==
-- A student may send fixes once for each returned try of a quiz with Corrections on; they are kept with the try and
-- shown to the teacher. On such a quiz the right answers reach a student only after they send their fixes (or when
-- nothing they answered could be fixed, or the teacher ends fixing). Points back are a suggestion the teacher
-- confirms with Update and Return.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; the running role owns the quiz table and what it
-- patches; each of the three functions it patches is the one it was written against, or as this file leaves it (a
-- second run); the functions it calls are live's; the new functions and table are absent or this file's; a column it
-- adds is absent or of its type; the columns it reads are there. Its last step checks every md5, the grants and the table's row security.
--
-- == What it does not depend on ==
-- Collation and locale: nothing is sorted by text. Time zone: no day is worked out here. Version: the guard stops on
-- anything but 17. Search path: the file sets its own and every function pins its own. The applying role: its
-- ownership is checked; grants are set by name. No backslash and no non-ASCII character is in the file.
--
-- == Locks ==
-- Short ones. Adding the column takes the quiz table's access exclusive lock for a moment; making the table with its
-- two foreign keys takes share row exclusive on quiz_attempt and quiz_question until the file commits (a moment). A
-- save in flight is waited for up to five seconds; past that the file stops with "lock timeout" and nothing is
-- applied: run it again. quiz_fix takes the quiz (key share, as quiz_send) and then the student's quiz lock (the
-- advisory lock quiz_save, quiz_send, reopen_quiz and confirm_quiz take for one student), and then writes its rows
-- (which take key share on the try and the question). It never takes the class's lock, so the order every writer keeps
-- (the piece, the quiz, the class's lock, then one student's rows) holds: a teacher's call that holds the class's lock
-- and waits for the student's lock (confirm_quiz) is never waited on by quiz_fix. close_quiz_fixes takes the piece
-- (key share) and the quiz for update, the first two of save_quiz's, and nothing after: a Send Fixes in flight finishes
-- first, and one that starts after it waits and then finds fixing ended.
--
-- == How to apply ==
-- Only on the owner's OK, after 2026120801. Tested on a throwaway PostgreSQL 17, ICU en-US and C
-- (local-test/sections/2026-12-08-quiz-corrections.md).
--   0. local-test/quiz-corrections-live-fingerprints.sql, read-only. Expected: no rows.
--   1. local-test/quiz-corrections-live-precheck.sql, read-only. Expected: no rows.
--   2. This whole file as one migration named quiz_corrections.
--   3. local-test/quiz-corrections-live-postcheck.sql. Every row ok.
--   4. After this pull request merges, deploy the student-submit edge function from main.
--   5. migrations/baseline/ and docs/schema.generated.sql in this pull request are as live will be after the apply.
-- Undo: local-test/quiz-corrections-undo.sql. Revert the app first: the app this pull request releases always sends
-- corrections, which the undone save_quiz refuses, so every quiz save would wait in the outbox. The undo puts the three
-- functions back byte for byte, drops quiz_fix and close_quiz_fixes, the table quiz_fix (DELETING EVERY FIX A STUDENT
-- SENT) and both columns (every quiz's Corrections setting and Show Answers to Everyone). A grade an Update and Return
-- wrote stays as it was written.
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
    _c    text;
    _me   oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    if exists (select 1 from pg_proc p
                where p.oid in (to_regprocedure('public.save_quiz(uuid,jsonb,uuid)'),
                                to_regprocedure('public.list_quiz_tries(uuid)'),
                                to_regprocedure('student_submit.quiz_result(text,uuid,uuid,text)'))
                  and p.proowner is distinct from _me)
       or (select relowner from pg_class where oid = to_regclass('public.quiz')) is distinct from _me then
        raise exception 'Run this as the owner of the functions it patches and the quiz table (% is not). Nothing was changed.', current_user;
    end if;
    -- What the new code calls, as live has it.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relied
            ('student_submit._session_class(text,uuid)', '1ae94981ff32f804d12079a24bd7b41a'),
            ('student_submit._quiz_questions(uuid,jsonb)', '45b77116ae56a65b8686021536d40c17'),
            ('student_submit._write_limit(uuid,text,integer)', 'c2edfa96402a2eb7a839db3c106e11a9'),
            ('student_submit._returned_grade(uuid,uuid)', '21706ae9eec783107d9da24e52e1855a'),
            ('student_submit._quiz_window(uuid,uuid,uuid)', '0fc4098c7606df2810d9d8b2c576574f'),
            ('public._grade_copy(uuid,uuid)', 'bdb136d271ad936d633d7029fae91642'),
            ('fv_private.quiz_answer_of(text,jsonb,jsonb,jsonb)', '4adcd313f4839af851fc514729ff7e96'),
            ('public.fv_owns_assessment(uuid)', '9f4c680c35f9f3ac32e8290824707673'),
            ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
            ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- Patched in place: as live has it (after 2026120801), or as this file leaves it (a second run).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('public.save_quiz(uuid,jsonb,uuid)', '450b803d67b609db84966c21a7af3fe7', '7451c53dc2ab32a435431866e8b27353'),
            ('public.list_quiz_tries(uuid)', 'f74c48af8efd2dc251bbd4b7d43d9a1e', '39e2c292575b577a47640efe4414a681'),
            ('student_submit.quiz_result(text,uuid,uuid,text)', 'b6a161785de01b03a86f9fbc8b5a2df8', '236b911d6dc093d59df5dee7d13b1075')
            -- FINGERPRINTS-END
        ) as v(fn, before, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.before and _md5 <> _f.becomes then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.before;
        end if;
    end loop;
    -- New: absent, or as this file makes it (a second run).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN new
            ('student_submit.quiz_fix(text,uuid,uuid,jsonb,text)', '2046b1f068dec7c99c2f1e5a01b9431b'),
            ('public.close_quiz_fixes(uuid,uuid)', '2fc22aac15931905c75520642c95722d')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> 'absent' and _md5 <> _f.becomes then
            raise exception '% is there and is not this file''s (found %). Nothing was changed.', _f.fn, _md5;
        end if;
    end loop;
    if exists (select 1 from pg_proc p
                where (p.proname = 'quiz_fix' and p.oid <> coalesce(to_regprocedure('student_submit.quiz_fix(text,uuid,uuid,jsonb,text)'), 0))
                   or (p.proname = 'close_quiz_fixes' and p.oid <> coalesce(to_regprocedure('public.close_quiz_fixes(uuid,uuid)'), 0))) then
        raise exception 'A function named quiz_fix or close_quiz_fixes is there with other arguments. Nothing was changed.';
    end if;
    if to_regclass('public.quiz_fix') is not null
       and (select relowner from pg_class where oid = to_regclass('public.quiz_fix')) is distinct from _me then
        raise exception 'A table named quiz_fix is there and is not this role''s. Nothing was changed.';
    end if;
    if exists (select 1 from pg_attribute where attrelid = to_regclass('public.quiz') and attname = 'corrections' and not attisdropped
                  and atttypid <> 'text'::regtype) then
        raise exception 'quiz.corrections is there and is not text. Nothing was changed.';
    end if;
    if exists (select 1 from pg_attribute where attrelid = to_regclass('public.quiz') and attname = 'fixes_closed_at' and not attisdropped
                  and atttypid <> 'timestamptz'::regtype) then
        raise exception 'quiz.fixes_closed_at is there and is not a timestamptz. Nothing was changed.';
    end if;
    -- The columns the new code reads.
    for _f in
        select * from (values
            ('public.quiz', array['assessment_id', 'shows', 'add_total', 'tries']),
            ('public.assessment', array['id', 'course_id']),
            ('public.quiz_attempt', array['id', 'assessment_id', 'enrollment_id', 'sent_at', 'marked', 'question_order']),
            ('public.quiz_question', array['id', 'assessment_id', 'kind', 'choices', 'multiple', 'body', 'archived_at', 'for_everyone']),
            ('public.quiz_review', array['attempt_id', 'question_id', 'reason']),
            ('public.quiz_answer', array['attempt_id', 'question_id', 'given_points']),
            ('public.grade_return', array['enrollment_id', 'assessment_id', 'is_draft', 'returned_copy'])
        ) as v(tbl, cols)
    loop
        select string_agg(c, ', ') into _c from unnest(_f.cols) c
         where not exists (select 1 from pg_attribute where attrelid = to_regclass(_f.tbl) and attname = c and not attisdropped);
        if _c is not null then
            raise exception '% has no column %. Nothing was changed.', _f.tbl, _c;
        end if;
    end loop;
end
$guard$;

-- == 2. The setting: Corrections off (null), or its Points Back ==
alter table public.quiz add column if not exists corrections text;
do $check$
begin
    if not exists (select 1 from pg_constraint where conrelid = 'public.quiz'::regclass and conname = 'quiz_corrections_check') then
        alter table public.quiz add constraint quiz_corrections_check check (corrections in ('none', 'half', 'all'));
    end if;
end
$check$;
comment on column public.quiz.corrections is
    'Corrections (2026120802): null is off; on, the points a right fix earns back: none, half or all. Written by save_quiz; read by quiz_result, quiz_fix and the teacher''s app (list_quiz).';
-- When the teacher ended fixing for the quiz (Show Answers to Everyone): from then nothing more can be fixed, every
-- student is given the right answers as the quiz shows them, and the fixes already sent keep counting.
alter table public.quiz add column if not exists fixes_closed_at timestamptz;
comment on column public.quiz.fixes_closed_at is
    'Corrections (2026120802): when the teacher ended fixing (Show Answers to Everyone), or null. Written by close_quiz_fixes only; read by quiz_result and the teacher''s app (list_quiz).';

-- == 3. The table: one student's fix of one answer ==
create table if not exists public.quiz_fix (
    attempt_id    uuid        not null,
    question_id   uuid        not null,
    assessment_id uuid        not null,
    answer        jsonb       not null,
    why           text,
    sent_at       timestamptz not null default now(),
    constraint quiz_fix_pkey primary key (attempt_id, question_id),
    constraint quiz_fix_attempt_fkey foreign key (attempt_id, assessment_id)
        references public.quiz_attempt (id, assessment_id) on delete cascade,
    constraint quiz_fix_question_fkey foreign key (question_id, assessment_id)
        references public.quiz_question (id, assessment_id) on delete cascade,
    constraint quiz_fix_answer_check check (jsonb_typeof(answer) in ('array', 'boolean', 'number', 'object')
                                            or (jsonb_typeof(answer) = 'string' and char_length(answer #>> '{}') <= 5000)),
    constraint quiz_fix_why_check check (char_length(why) between 1 and 500)
);
create index if not exists quiz_fix_question_idx on public.quiz_fix (question_id);
alter table public.quiz_fix enable row level security;
revoke all on table public.quiz_fix from public, anon, authenticated, service_role;
comment on table public.quiz_fix is
    'Corrections (2026120802): a student''s fix of one answer marked Not Right on a returned try, sent once with the try''s other fixes. Written by student_submit.quiz_fix only; read by quiz_result and list_quiz_tries.';

-- == 4. The three functions, patched in place ==
do $patch$
declare
    _e     record;
    _def   text;
    _hits  int;
    _new   text;
begin
    for _e in
        select * from (values
            ('public.save_quiz(uuid,jsonb,uuid)',
             $a$jsonb_object_keys(p_quiz - 'passages') k)$a$,
             $b$jsonb_object_keys(p_quiz - 'passages' - 'corrections') k)$b$),
            ('public.save_quiz(uuid,jsonb,uuid)',
             $a$    elsif jsonb_typeof(p_quiz->'questions') <> 'array' then$a$,
             $b$    -- 2026120802: Corrections may be left out (the quiz keeps what it has); null is off.
    elsif coalesce(jsonb_typeof(p_quiz->'corrections'), 'null') not in ('string', 'null')
       or (jsonb_typeof(p_quiz->'corrections') = 'string' and p_quiz->>'corrections' not in ('none', 'half', 'all')) then
        _bad := 'Corrections must be none, half or all, or null for off.';
    elsif jsonb_typeof(p_quiz->'questions') <> 'array' then$b$),
            ('public.save_quiz(uuid,jsonb,uuid)',
             $a$accept_until = (p_quiz->>'accept_until')::date, updated_at = now()$a$,
             $b$accept_until = (p_quiz->>'accept_until')::date,
                    corrections = case when p_quiz ? 'corrections' then p_quiz->>'corrections' else corrections end,
                    updated_at = now()$b$),
            ('public.list_quiz_tries(uuid)',
             $a$                                        from quiz_review v where v.attempt_id = t.id), '[]'::jsonb))$a$,
             $b$                                        from quiz_review v where v.attempt_id = t.id), '[]'::jsonb),
                                  -- 2026120802: the student's fixes of this try's answers (quiz_fix).
                                  'fixes', coalesce((
                                      select jsonb_agg(jsonb_build_object('question_id', f.question_id, 'answer', f.answer, 'why', f.why,
                                                                          'sent_at', f.sent_at) order by f.question_id)
                                        from quiz_fix f where f.attempt_id = t.id), '[]'::jsonb))$b$),
            ('student_submit.quiz_result(text,uuid,uuid,text)',
             $a$    _left  int;
begin$a$,
             $b$    _left  int;
    -- 2026120802: Corrections: the questions this student may fix, and when the fixes were sent.
    _fixable uuid[];
    _fixed   timestamptz;
    _hide    boolean := false;
begin$b$),
            ('student_submit.quiz_result(text,uuid,uuid,text)',
             $a$    -- 4. What the quiz shows.$a$,
             $b$    -- 2026120802: Corrections. With them on, a quiz that shows which were right lets the student fix each answer the
    -- returned marking has Not Right, once: a choice, True or False, a number or a Short Answer (never Text; Stage 4's
    -- kinds come with their own slices), worth points, and only one the key marks: not one the teacher decided for this
    -- student (Change Points, Count As Right, Doesn't Count, Points for This Answer at or above what it is worth), a
    -- Short Answer given points by hand, or a question Dropped or given Full Points for everyone, the rule
    -- shared/calc.js's _quizFixed keeps. Until the fixes are sent no question carries the right
    -- answer, why or the accepted answers (call 7), unless there is nothing to fix, or the teacher has ended fixing
    -- (Show Answers to Everyone, fixes_closed_at).
    if _z.corrections is not null and _z.shows in ('right', 'answers') then
        select coalesce(array_agg((q.e->>'id')::uuid), '{}') into _fixable
          from jsonb_array_elements(student_submit._quiz_questions(p_assessment_id, _t.question_order)) q(e)
         where _z.fixes_closed_at is null
           and q.e->>'kind' in ('choice', 'true_false', 'number', 'short')
           and exists (select 1 from jsonb_each(case when jsonb_typeof(_t.marked->'questions') = 'object'
                                                     then _t.marked->'questions' end) x(k, v)
                        where case when pg_input_is_valid(x.k, 'uuid') then x.k::uuid end = (q.e->>'id')::uuid
                          and x.v->>'result' = 'wrong')
           and coalesce((q.e->>'points')::numeric, 0) > 0
           and not exists (select 1 from quiz_review v where v.attempt_id = _t.id and v.question_id = (q.e->>'id')::uuid
                              and (v.reason in ('changed', 'right', 'out')
                                   or (v.reason = 'answer' and v.points >= coalesce((q.e->>'points')::numeric, 0))))
           and not exists (select 1 from quiz_answer n where n.attempt_id = _t.id and n.question_id = (q.e->>'id')::uuid
                              and n.given_points is not null)
           and not exists (select 1 from quiz_question x where x.id = (q.e->>'id')::uuid and x.for_everyone is not null);
        select max(f.sent_at) into _fixed from quiz_fix f where f.attempt_id = _t.id;
        _hide := _fixed is null and cardinality(_fixable) > 0;
    end if;
    -- 4. What the quiz shows.$b$),
            ('student_submit.quiz_result(text,uuid,uuid,text)',
             $a$    return jsonb_build_object('ok', true, 'returned', true, 'shows', _z.shows)
        || case when _z.add_total$a$,
             $b$    return jsonb_build_object('ok', true, 'returned', true, 'shows', _z.shows)
        || case when _fixable is not null
                then jsonb_build_object('corrections', jsonb_build_object('back', _z.corrections, 'sent', _fixed is not null,
                                                                          'closed', _z.fixes_closed_at is not null))
                else '{}'::jsonb end
        || case when _z.add_total$b$),
            ('student_submit.quiz_result(text,uuid,uuid,text)',
             $a$'result', m.result)$a$,
             $b$'result', m.result)
                          -- 2026120802: Corrections: whether this answer may be fixed now, and the fix once sent.
                          || case when _fixable is not null
                                  then jsonb_build_object('can_fix', _fixed is null and (q.e->>'id')::uuid = any (_fixable),
                                                          'fix', (select jsonb_build_object('answer', f.answer, 'why', f.why)
                                                                    from quiz_fix f
                                                                   where f.attempt_id = _t.id and f.question_id = (q.e->>'id')::uuid))
                                  else '{}'::jsonb end$b$),
            ('student_submit.quiz_result(text,uuid,uuid,text)',
             $a$case when _z.shows = 'answers' then jsonb_build_object('answer', k.answer, 'why', k.why)$a$,
             $b$case when _z.shows = 'answers' and not _hide then jsonb_build_object('answer', k.answer, 'why', k.why)$b$)
        ) as v(sig, edit_from, edit_to)
    loop
        _def := pg_get_functiondef(to_regprocedure(_e.sig));
        continue when position(_e.edit_to in _def) > 0;  -- as this file leaves it (the guard checked its md5)
        _hits := (length(_def) - length(replace(_def, _e.edit_from, ''))) / length(_e.edit_from);
        if _hits <> 1 then
            raise exception '% has % matches for "%", expected 1. Nothing was changed.', _e.sig, _hits, _e.edit_from;
        end if;
        _new := replace(_def, _e.edit_from, _e.edit_to);
        execute _new;
    end loop;
end
$patch$;

-- == 5. The student's: Send Fixes ==
CREATE OR REPLACE FUNCTION student_submit.quiz_fix(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_fixes jsonb, p_ip_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
declare
    _s     jsonb := student_submit._session_class(p_session_token, p_enrollment_id);
    _r     jsonb;
    _t     uuid;
    _it    jsonb;
    _q     quiz_question%rowtype;
    _a     jsonb;
    _why   text;
    _rows  jsonb := '[]'::jsonb;
    _no    jsonb;
    _at    timestamptz;
    -- What is trimmed from both ends of What Went Wrong: ASCII white space and the no-break spaces 160 and 8239, as
    -- every typed answer is (quiz_save, fv_private.quiz_answer_of).
    _edges constant text := chr(9) || chr(10) || chr(11) || chr(12) || chr(13) || chr(32) || chr(160) || chr(8239);
begin
    if _s ? 'error' then
        return jsonb_build_object('ok', false, 'error', _s->>'error');
    end if;
    -- The quiz for key share, then this student's quiz lock, as quiz_send takes them. No class lock: nothing here
    -- writes a grade or the grade's copy.
    perform 1 from quiz z where z.assessment_id = p_assessment_id
       and exists (select 1 from assessment a where a.id = z.assessment_id and a.course_id = (_s->>'course_id')::uuid) for key share;
    if not found then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    perform pg_advisory_xact_lock(hashtext('fv.quiz'), hashtext(p_assessment_id::text || ':' || p_enrollment_id::text));
    -- What this student is shown now, read after the locks: an answer is fixed only where that view offers it.
    _r := student_submit.quiz_result(p_session_token, p_enrollment_id, p_assessment_id, p_ip_hash);
    if not coalesce((_r->>'ok')::boolean, false) then
        return jsonb_build_object('ok', false, 'error', coalesce(_r->>'error', 'not_found'));
    end if;
    if not coalesce((_r->>'returned')::boolean, false) or jsonb_typeof(_r->'corrections') is distinct from 'object' then
        return jsonb_build_object('ok', false, 'error', 'not_fixable');
    end if;
    -- The try that was returned, as quiz_result reads it: the returned copy while a draft waits, else the grade's.
    select ((case when g.is_draft then g.returned_copy else public._grade_copy(p_enrollment_id, p_assessment_id) end)->'quiz'->>'try')::uuid
      into _t
      from grade_return g where g.enrollment_id = p_enrollment_id and g.assessment_id = p_assessment_id;
    -- Sent already: the fixes stand, and the same call again answers as the first did.
    if coalesce((_r->'corrections'->>'sent')::boolean, false) then
        return jsonb_build_object('ok', true, 'sent_at', (select max(f.sent_at) from quiz_fix f where f.attempt_id = _t));
    end if;
    if _t is null or jsonb_typeof(p_fixes) is distinct from 'array' or jsonb_array_length(p_fixes) not between 1 and 100 then
        return jsonb_build_object('ok', false, 'error', case when _t is null then 'not_fixable' else 'bad_fixes' end);
    end if;
    for _it in select v from jsonb_array_elements(p_fixes) v loop
        if (case when jsonb_typeof(_it) <> 'object' then true
                 else _it - 'question_id' - 'answer' - 'why' <> '{}'::jsonb or not (_it ? 'question_id' and _it ? 'answer')
                      or jsonb_typeof(_it->'question_id') <> 'string' or not pg_input_is_valid(_it->>'question_id', 'uuid')
                      or coalesce(jsonb_typeof(_it->'why'), 'null') not in ('string', 'null') end) then
            return jsonb_build_object('ok', false, 'error', 'bad_fixes');
        end if;
        -- A question the view offers to fix, named once.
        if not exists (select 1 from jsonb_array_elements(_r->'questions') x
                        where x->>'id' = lower(_it->>'question_id') and (x->>'can_fix')::boolean)
           or exists (select 1 from jsonb_array_elements(_rows) y where y->>'question_id' = lower(_it->>'question_id')) then
            return jsonb_build_object('ok', false, 'error', 'not_fixable');
        end if;
        select * into _q from quiz_question x
         where x.id = (_it->>'question_id')::uuid and x.assessment_id = p_assessment_id and x.archived_at is null;
        if not found then
            return jsonb_build_object('ok', false, 'error', 'not_fixable');
        end if;
        -- The answer's shape for its kind, as quiz_save checks it. A fix is an answer: none is refused.
        _a := null;
        if _q.kind = 'choice' then
            if jsonb_typeof(_it->'answer') = 'array'
               and jsonb_array_length(_it->'answer') between 1 and (case when _q.multiple then 20 else 1 end)
               and not exists (select 1 from jsonb_array_elements(_it->'answer') r
                                where not exists (select 1 from jsonb_array_elements(_q.choices) c where c->'id' = r))
               and (select count(distinct r) from jsonb_array_elements(_it->'answer') r) = jsonb_array_length(_it->'answer') then
                select jsonb_agg(r order by (r #>> '{}') collate "C") into _a from jsonb_array_elements(_it->'answer') r;
            end if;
        elsif _q.kind = 'true_false' then
            if jsonb_typeof(_it->'answer') = 'boolean' then
                _a := _it->'answer';
            end if;
        elsif _q.kind in ('short', 'blanks', 'match', 'order') or (_q.kind = 'number' and jsonb_typeof(_it->'answer') = 'string') then
            _a := fv_private.quiz_answer_of(_q.kind, _q.choices, _q.body, _it->'answer');
        elsif _q.kind = 'number' then
            if jsonb_typeof(_it->'answer') = 'number' and abs((_it->'answer' #>> '{}')::numeric) <= 1e12 then
                _a := _it->'answer';
            end if;
        end if;
        if _a is null then
            return jsonb_build_object('ok', false, 'error', 'bad_answer', 'question_id', _q.id);
        end if;
        _why := nullif(btrim(_it->>'why', _edges), '');
        if char_length(_why) > 500 then
            return jsonb_build_object('ok', false, 'error', 'bad_fixes');
        end if;
        _rows := _rows || jsonb_build_object('question_id', _q.id, 'answer', _a, 'why', _why);
    end loop;
    _no := student_submit._write_limit((_s->>'card_id')::uuid, 'quiz', 600);
    if _no is not null then
        return _no;
    end if;
    _at := clock_timestamp();
    insert into quiz_fix (attempt_id, question_id, assessment_id, answer, why, sent_at)
    select _t, (y->>'question_id')::uuid, p_assessment_id, y->'answer', y->>'why', _at
      from jsonb_array_elements(_rows) y;
    return jsonb_build_object('ok', true, 'sent_at', _at);
end;
$function$;
revoke all on function student_submit.quiz_fix(text,uuid,uuid,jsonb,text) from public, anon, authenticated;
grant execute on function student_submit.quiz_fix(text,uuid,uuid,jsonb,text) to service_role;
-- And to student-submit's own login, where 2026112402 made it (live has it; a rebuilt database may not).
do $grant$
begin
    if exists (select 1 from pg_roles where rolname = 'fv_student_submit') then
        grant execute on function student_submit.quiz_fix(text,uuid,uuid,jsonb,text) to fv_student_submit;
    end if;
end
$grant$;

-- == 6. The teacher's: Show Answers to Everyone ==
CREATE OR REPLACE FUNCTION public.close_quiz_fixes(p_assessment_id uuid, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _cached jsonb;
    _at     timestamptz;
    _on     text;
    _out    jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'close_quiz_fixes');
    if _cached is not null then
        return _cached;
    end if;
    if not fv_owns_assessment(p_assessment_id) then raise exception 'not found' using errcode = 'P0002'; end if;
    -- The piece, then its quiz for update, as save_quiz takes them: a Send Fixes in flight (it holds the quiz for key
    -- share) finishes first, and one that starts after waits, then finds fixing ended. No class lock: no grade moves.
    perform 1 from assessment where id = p_assessment_id for key share;
    select z.fixes_closed_at, z.corrections into _at, _on from quiz z where z.assessment_id = p_assessment_id for update;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
    if _on is null then
        raise exception 'corrections_off' using errcode = '22023', detail = 'Corrections is off on this quiz.';
    end if;
    -- Once ended it stays ended, even if Corrections is turned off and on again: a student may already have seen the
    -- right answers. The same call again answers when it was.
    if _at is null then
        update quiz set fixes_closed_at = now() where assessment_id = p_assessment_id returning fixes_closed_at into _at;
    end if;
    _out := jsonb_build_object('fixes_closed_at', _at);
    perform fv_idem_store(p_idempotency_key, 'close_quiz_fixes', _out);
    return _out;
end;
$function$;
revoke all on function public.close_quiz_fixes(uuid,uuid) from public, anon, service_role;
grant execute on function public.close_quiz_fixes(uuid,uuid) to authenticated;

-- == 7. The last check: everything as written ==
do $final$
declare
    _f    record;
    _md5  text;
    _bad  text[] := '{}';
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN after
            ('public.save_quiz(uuid,jsonb,uuid)', '7451c53dc2ab32a435431866e8b27353'),
            ('public.list_quiz_tries(uuid)', '39e2c292575b577a47640efe4414a681'),
            ('student_submit.quiz_result(text,uuid,uuid,text)', '236b911d6dc093d59df5dee7d13b1075'),
            ('student_submit.quiz_fix(text,uuid,uuid,jsonb,text)', '2046b1f068dec7c99c2f1e5a01b9431b'),
            ('public.close_quiz_fixes(uuid,uuid)', '2fc22aac15931905c75520642c95722d')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            _bad := _bad || format('%s has md5 %s', _f.fn, _md5);
        end if;
    end loop;
    if not has_function_privilege('service_role', 'student_submit.quiz_fix(text,uuid,uuid,jsonb,text)', 'execute')
       or has_function_privilege('authenticated', 'student_submit.quiz_fix(text,uuid,uuid,jsonb,text)', 'execute')
       or has_function_privilege('anon', 'student_submit.quiz_fix(text,uuid,uuid,jsonb,text)', 'execute') then
        _bad := _bad || 'grant: quiz_fix is not run by the edge function alone'::text;
    end if;
    if exists (select 1 from pg_roles where rolname = 'fv_student_submit')
       and not has_function_privilege('fv_student_submit', 'student_submit.quiz_fix(text,uuid,uuid,jsonb,text)', 'execute') then
        _bad := _bad || 'grant: fv_student_submit cannot run quiz_fix'::text;
    end if;
    if not has_function_privilege('authenticated', 'public.close_quiz_fixes(uuid,uuid)', 'execute')
       or has_function_privilege('anon', 'public.close_quiz_fixes(uuid,uuid)', 'execute') then
        _bad := _bad || 'grant: close_quiz_fixes is not run by a teacher alone'::text;
    end if;
    if not has_function_privilege('authenticated', 'public.save_quiz(uuid,jsonb,uuid)', 'execute')
       or not has_function_privilege('authenticated', 'public.list_quiz_tries(uuid)', 'execute')
       or has_function_privilege('anon', 'public.save_quiz(uuid,jsonb,uuid)', 'execute')
       or has_function_privilege('anon', 'public.list_quiz_tries(uuid)', 'execute') then
        _bad := _bad || 'grant: save_quiz or list_quiz_tries is not run by whom it was'::text;
    end if;
    if not has_function_privilege('service_role', 'student_submit.quiz_result(text,uuid,uuid,text)', 'execute')
       or has_function_privilege('authenticated', 'student_submit.quiz_result(text,uuid,uuid,text)', 'execute')
       or has_function_privilege('anon', 'student_submit.quiz_result(text,uuid,uuid,text)', 'execute') then
        _bad := _bad || 'grant: quiz_result is not run by whom it was'::text;
    end if;
    if not (select relrowsecurity from pg_class where oid = to_regclass('public.quiz_fix'))
       or exists (select 1 from pg_policy where polrelid = to_regclass('public.quiz_fix'))
       or has_table_privilege('anon', 'public.quiz_fix', 'select')
       or has_table_privilege('authenticated', 'public.quiz_fix', 'select')
       or has_table_privilege('authenticated', 'public.quiz_fix', 'insert')
       or has_table_privilege('service_role', 'public.quiz_fix', 'select') then
        _bad := _bad || 'the table quiz_fix is open to a visitor, a teacher or the service role'::text;
    end if;
    if exists (select 1 from public.quiz where corrections is not null and corrections not in ('none', 'half', 'all')) then
        _bad := _bad || 'quiz.corrections holds a value it may not'::text;
    end if;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

commit;
