-- Undo for migrations/2026120802_quiz_corrections.sql (2026-12-08).
--
-- REVERT THE APP FIRST. The app the pull request releases always sends corrections in a quiz save, which the undone
-- save_quiz refuses ("bad_quiz"): with the app still out, every quiz save would wait in the teacher's outbox.
--
-- IT DELETES EVERY FIX A STUDENT SENT: it drops the table quiz_fix. It also drops the columns quiz.corrections and
-- quiz.fixes_closed_at (every quiz's Corrections setting and Show Answers to Everyone), and the functions quiz_fix and
-- close_quiz_fixes. It puts save_quiz, list_quiz_tries and the student's quiz_result back byte for byte (their live
-- md5s, read on gradebook-prod on 2026-12-08) by taking the file's edits out. Each quiz is then as before the file: no
-- corrections, and its answers shown as its Shown on Return says. A grade an Update and Return wrote stays as it was
-- written. Safe to run twice, and on a database the file never touched. It stops with nothing changed if any of the
-- three is neither live's nor as the file leaves it.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $guard$
declare
    _f    record;
    _md5  text;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo
            ('public.save_quiz(uuid,jsonb,uuid)', '450b803d67b609db84966c21a7af3fe7', '7451c53dc2ab32a435431866e8b27353'),
            ('public.list_quiz_tries(uuid)', 'f74c48af8efd2dc251bbd4b7d43d9a1e', '39e2c292575b577a47640efe4414a681'),
            ('student_submit.quiz_result(text,uuid,uuid,text)', 'b6a161785de01b03a86f9fbc8b5a2df8', '236b911d6dc093d59df5dee7d13b1075')
            -- FINGERPRINTS-END
        ) as v(fn, live, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.live and _md5 <> _f.becomes then
            raise exception '% is neither live''s nor as 2026120802 leaves it (md5 %). Nothing was changed.', _f.fn, _md5;
        end if;
    end loop;
end
$guard$;

-- The function first: it reads the table and the column.
drop function if exists student_submit.quiz_fix(text, uuid, uuid, jsonb, text);
drop function if exists public.close_quiz_fixes(uuid, uuid);

-- The three, with the file's edits taken out, last first (a variable goes after what reads it).
do $undo$
declare
    _e     record;
    _def   text;
    _hits  int;
begin
    for _e in
        select * from (values
            ('student_submit.quiz_result(text,uuid,uuid,text)',
             $b$case when _z.shows = 'answers' and not _hide then jsonb_build_object('answer', k.answer, 'why', k.why)$b$,
             $a$case when _z.shows = 'answers' then jsonb_build_object('answer', k.answer, 'why', k.why)$a$),
            ('student_submit.quiz_result(text,uuid,uuid,text)',
             $b$'result', m.result)
                          -- 2026120802: Corrections: whether this answer may be fixed now, and the fix once sent.
                          || case when _fixable is not null
                                  then jsonb_build_object('can_fix', _fixed is null and (q.e->>'id')::uuid = any (_fixable),
                                                          'fix', (select jsonb_build_object('answer', f.answer, 'why', f.why)
                                                                    from quiz_fix f
                                                                   where f.attempt_id = _t.id and f.question_id = (q.e->>'id')::uuid))
                                  else '{}'::jsonb end$b$,
             $a$'result', m.result)$a$),
            ('student_submit.quiz_result(text,uuid,uuid,text)',
             $b$    return jsonb_build_object('ok', true, 'returned', true, 'shows', _z.shows)
        || case when _fixable is not null
                then jsonb_build_object('corrections', jsonb_build_object('back', _z.corrections, 'sent', _fixed is not null,
                                                                          'closed', _z.fixes_closed_at is not null))
                else '{}'::jsonb end
        || case when _z.add_total$b$,
             $a$    return jsonb_build_object('ok', true, 'returned', true, 'shows', _z.shows)
        || case when _z.add_total$a$),
            ('student_submit.quiz_result(text,uuid,uuid,text)',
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
    -- 4. What the quiz shows.$b$,
             $a$    -- 4. What the quiz shows.$a$),
            ('student_submit.quiz_result(text,uuid,uuid,text)',
             $b$    _left  int;
    -- 2026120802: Corrections: the questions this student may fix, and when the fixes were sent.
    _fixable uuid[];
    _fixed   timestamptz;
    _hide    boolean := false;
begin$b$,
             $a$    _left  int;
begin$a$),
            ('public.list_quiz_tries(uuid)',
             $b$                                        from quiz_review v where v.attempt_id = t.id), '[]'::jsonb),
                                  -- 2026120802: the student's fixes of this try's answers (quiz_fix).
                                  'fixes', coalesce((
                                      select jsonb_agg(jsonb_build_object('question_id', f.question_id, 'answer', f.answer, 'why', f.why,
                                                                          'sent_at', f.sent_at) order by f.question_id)
                                        from quiz_fix f where f.attempt_id = t.id), '[]'::jsonb))$b$,
             $a$                                        from quiz_review v where v.attempt_id = t.id), '[]'::jsonb))$a$),
            ('public.save_quiz(uuid,jsonb,uuid)',
             $b$accept_until = (p_quiz->>'accept_until')::date,
                    corrections = case when p_quiz ? 'corrections' then p_quiz->>'corrections' else corrections end,
                    updated_at = now()$b$,
             $a$accept_until = (p_quiz->>'accept_until')::date, updated_at = now()$a$),
            ('public.save_quiz(uuid,jsonb,uuid)',
             $b$    -- 2026120802: Corrections may be left out (the quiz keeps what it has); null is off.
    elsif coalesce(jsonb_typeof(p_quiz->'corrections'), 'null') not in ('string', 'null')
       or (jsonb_typeof(p_quiz->'corrections') = 'string' and p_quiz->>'corrections' not in ('none', 'half', 'all')) then
        _bad := 'Corrections must be none, half or all, or null for off.';
    elsif jsonb_typeof(p_quiz->'questions') <> 'array' then$b$,
             $a$    elsif jsonb_typeof(p_quiz->'questions') <> 'array' then$a$),
            ('public.save_quiz(uuid,jsonb,uuid)',
             $b$jsonb_object_keys(p_quiz - 'passages' - 'corrections') k)$b$,
             $a$jsonb_object_keys(p_quiz - 'passages') k)$a$)
        ) as v(sig, edit_from, edit_to)
    loop
        _def := pg_get_functiondef(to_regprocedure(_e.sig));
        _hits := (length(_def) - length(replace(_def, _e.edit_from, ''))) / length(_e.edit_from);
        continue when _hits = 0;  -- not there: live's already (the guard checked its md5)
        if _hits <> 1 then
            raise exception '% has % matches for the edit, expected 1. Nothing was changed.', _e.sig, _hits;
        end if;
        execute replace(_def, _e.edit_from, _e.edit_to);
    end loop;
end
$undo$;

do $check$
declare
    _f    record;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo-live
            ('public.save_quiz(uuid,jsonb,uuid)', '450b803d67b609db84966c21a7af3fe7'),
            ('public.list_quiz_tries(uuid)', 'f74c48af8efd2dc251bbd4b7d43d9a1e'),
            ('student_submit.quiz_result(text,uuid,uuid,text)', 'b6a161785de01b03a86f9fbc8b5a2df8')
            -- FINGERPRINTS-END
        ) as v(fn, live)
    loop
        if md5(pg_get_functiondef(to_regprocedure(_f.fn))) is distinct from _f.live then
            raise exception '% did not come back as live''s. Nothing was changed.', _f.fn;
        end if;
    end loop;
end
$check$;

drop table if exists public.quiz_fix;
alter table public.quiz drop constraint if exists quiz_corrections_check;
alter table public.quiz drop column if exists corrections;
alter table public.quiz drop column if exists fixes_closed_at;

commit;
