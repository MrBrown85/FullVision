-- Students see what was last returned of a quiz (2026-12-05). NOT applied to live: Colin applies it after review.
-- Slice G7c of the Quiz Answers Board build (docs/plans/quiz-board-build-plan.md;
-- docs/decisions/2026-12-05-quiz-returned-copy.md). Rehearsed in local-test/sections/2026-12-05-quiz-returned-copy.md.
--
-- What broke: in a class that holds grades until Return, quiz_result chose what a student sees of a returned quiz by
-- comparing times with the last return (quiz_attempt.marked_at, quiz_review.updated_at). A write that moved a time
-- without changing what the student sees hid it and made nothing to return: Confirm again with the same marking hides
-- the whole result (live since 2026112407); Count As Right on an answer hides its note (2026120503).
--
-- What it changes, each function patched in place behind its live md5:
--   _grade_copy        a grade's copy gains "quiz": the confirmed try, its marking and its For the Student notes. A
--                      change to any of them is a change to the grade, kept by the grade_return rule: where grades
--                      wait for Return it waits as a draft that keeps the copy the student has, and putting it back
--                      ends the draft. A copy of other work is unchanged.
--   _grade_copy_remap  keeps "quiz".
--   quiz_result        reads the try, its marking and its notes from the copy the student page reads the grade from
--                      (the returned copy while a draft waits, else the grade as it is), never a time.
--   confirm_quiz, note_quiz_answer   take the class's lock first, as every grade_return writer does, and settle each
--                      student they change (_grade_return_settle).
--
-- Existing rows (a data change): every grade_return row of a student with a confirmed try gets the new copy as its
-- working copy. In a class that holds grades, a returned grade's copy as the student is given it gains the quiz as
-- quiz_result shows it today: the marking if it was confirmed by the last return, with the notes last written by then.
-- Where that is less than the quiz as it is now, the row becomes a draft that keeps it ("to return"): the student sees
-- what they see today until the teacher returns it. No score, try, note or time changes. The pre-check counts each.
--
-- Nothing in it depends on collation, locale, time zone or search path. It must be run by the functions' owner.
-- To apply, only on the owner's OK: local-test/quiz-returned-copy-live-fingerprints.sql (no rows), the pre-check,
-- this file as one migration named quiz_returned_copy, then the post-check (every row ok).
-- Undo: local-test/quiz-returned-copy-undo.sql.
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $guard$
declare
    _f   record;
    _md5 text;
    _me  oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    -- What the patched functions call, as live has them.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relied
            ('public._grade_return_settle(uuid,uuid)', '8dc3dd05b65d552076d2707bfd062b2d'),
            ('public._grade_return_apply(uuid,uuid,jsonb,jsonb)', '89899f9dbc1569f7f1cc4216e252eb32'),
            ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
            ('public._grade_return_lock(uuid)', '530dca441198b1546a4ec4967cd83b9f'),
            ('public._grade_return_holds(uuid)', '51d6525109333424405e826bbc303b90')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- The patched ones: as live has them, or as this file leaves them (a second run).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('public._grade_copy(uuid,uuid)', '77f76bb180db844fc54aaa93b3cfde2c', 'bdb136d271ad936d633d7029fae91642'),
            ('public._grade_copy_remap(jsonb,jsonb,jsonb,jsonb)', 'bf620b383ca4d2137a7a079cf49cdf5e', '0cc63b6bf2c7144b6ecc26309dc09530'),
            ('public.confirm_quiz(uuid,jsonb,uuid)', 'f7eb9fca29dfd3780aa1eb63d39ba25e', '89af92648ae27e06c17e44a5c43c4846'),
            ('public.note_quiz_answer(uuid,uuid,text,boolean,uuid)', '4fa22174eb40a48a0630e1b2f05f662a', '29aa242c09d10f1389fa6240dded8329'),
            ('student_submit.quiz_result(text,uuid,uuid,text)', 'cc857da0800cce5904b570e291db03a4', '214618207d5f941083f2661864e69d22')
            -- FINGERPRINTS-END
        ) as v(fn, before, becomes)
    loop
        if (select proowner from pg_proc where oid = to_regprocedure(_f.fn)) is distinct from _me then
            raise exception 'Run this as the owner of % (% is not). Nothing was changed.', _f.fn, current_user;
        end if;
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.before and _md5 <> _f.becomes then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.before;
        end if;
    end loop;
end
$guard$;

-- == The edits ==
-- Each text to change must be found once, or the file stops; an edit already made (a second run) is skipped. A
-- function's edits go in together, as one definition.
do $patch$
declare
    _p    record;
    _fn   text;
    _def  text;
    _new  text;
    _hits int;
begin
    for _p in
        select * from (values
            ('public._grade_copy(uuid,uuid)',
             $a$                    and s.value is not null and s.out_of > 0), '{}'::jsonb);$a$,
             $a$                    and s.value is not null and s.out_of > 0), '{}'::jsonb)
    -- 2026120505: a quiz's confirmed try, its marking and its For the Student notes: what the student is shown.
    || coalesce((select jsonb_build_object('quiz', jsonb_build_object('try', t.id, 'marked', t.marked, 'notes',
                        coalesce((select jsonb_object_agg(v.question_id::text, v.note) from quiz_review v
                                   where v.attempt_id = t.id and v.note is not null and not v.note_only_me), '{}'::jsonb)))
                   from quiz_attempt t
                  where t.enrollment_id = p_enrollment_id and t.assessment_id = p_assessment_id and t.marked is not null), '{}'::jsonb);$a$),
            ('public._grade_copy_remap(jsonb,jsonb,jsonb,jsonb)',
             $a$then jsonb_build_object('out_of', p_copy->'out_of') else '{}'::jsonb end end;$a$,
             $a$then jsonb_build_object('out_of', p_copy->'out_of') else '{}'::jsonb end
        -- 2026120505: and the quiz.
        || case when p_copy ? 'quiz' then jsonb_build_object('quiz', p_copy->'quiz') else '{}'::jsonb end end;$a$),
            ('public.confirm_quiz(uuid,jsonb,uuid)',
             $a$    if not fv_owns_assessment(p_assessment_id) then raise exception 'not found' using errcode = 'P0002'; end if;$a$,
             $a$    if not fv_owns_assessment(p_assessment_id) then raise exception 'not found' using errcode = 'P0002'; end if;
    -- 2026120505: the class's lock first, as every grade_return writer takes it.
    perform _grade_return_lock_first((select a.course_id from assessment a where a.id = p_assessment_id));$a$),
            ('public.confirm_quiz(uuid,jsonb,uuid)',
             $a$    perform fv_idem_store(p_idempotency_key, 'confirm_quiz', jsonb_build_object('confirmed', _done));$a$,
             $a$    -- 2026120505: what each student is shown of the quiz is in their grade's copy.
    for _e in select distinct t.enrollment_id from quiz_attempt t where t.id = any(_ids) order by 1 loop
        perform _grade_return_settle(_e, p_assessment_id);
    end loop;
    perform fv_idem_store(p_idempotency_key, 'confirm_quiz', jsonb_build_object('confirmed', _done));$a$),
            ('public.note_quiz_answer(uuid,uuid,text,boolean,uuid)',
             $a$    select t.assessment_id, t.sent_at into _t from quiz_attempt t$a$,
             $a$    select t.assessment_id, t.sent_at, t.enrollment_id, e.course_id into _t from quiz_attempt t$a$),
            ('public.note_quiz_answer(uuid,uuid,text,boolean,uuid)',
             $a$    if not found or not fv_owns_assessment(_t.assessment_id) then raise exception 'not found' using errcode = 'P0002'; end if;$a$,
             $a$    if not found or not fv_owns_assessment(_t.assessment_id) then raise exception 'not found' using errcode = 'P0002'; end if;
    -- 2026120505: the class's lock first, as every grade_return writer takes it.
    perform _grade_return_lock_first(_t.course_id);$a$),
            ('public.note_quiz_answer(uuid,uuid,text,boolean,uuid)',
             $a$    _out := jsonb_build_object('review',$a$,
             $a$    -- 2026120505: a For the Student note is in the grade's copy.
    perform _grade_return_settle(_t.enrollment_id, _t.assessment_id);
    _out := jsonb_build_object('review',$a$),
            ('student_submit.quiz_result(text,uuid,uuid,text)',
             $a$    _draft boolean;$a$,
             $a$    _q     jsonb;$a$),
            ('student_submit.quiz_result(text,uuid,uuid,text)',
             $a$    select g.returned_at, g.is_draft into _at, _draft
      from grade_return g where g.enrollment_id = p_enrollment_id and g.assessment_id = p_assessment_id;
    -- The one confirmed try (quiz_attempt_one_marked_idx).
    select * into _t from quiz_attempt t
     where t.assessment_id = p_assessment_id and t.enrollment_id = p_enrollment_id and t.marked is not null;$a$,
             $a$    -- 2026120505: the confirmed try, its marking and its notes as the grade's copy holds them: the returned copy
    -- while a draft waits, else the grade as it is (as _returned_grade reads the grade).
    select g.returned_at, (case when g.is_draft then g.returned_copy else public._grade_copy(p_enrollment_id, p_assessment_id) end)->'quiz'
      into _at, _q
      from grade_return g where g.enrollment_id = p_enrollment_id and g.assessment_id = p_assessment_id;
    select * into _t from quiz_attempt t where t.id = (_q->>'try')::uuid;
    _t.marked := _q->'marked';$a$),
            ('student_submit.quiz_result(text,uuid,uuid,text)',
             $a$           -- 3. One try confirmed, and returned since: by the time where saves wait for Return, else no draft waiting.
           and _t.id is not null
           and case when public._grade_return_holds(p_enrollment_id) then _t.marked_at <= _at else not _draft end,$a$,
             $a$           -- 3. A confirmed try in that copy.
           and _t.id is not null,$a$),
            ('student_submit.quiz_result(text,uuid,uuid,text)',
             $a$                          || jsonb_build_object('note', (select v.note from quiz_review v
                                                          where v.attempt_id = _t.id and v.question_id = (q.e->>'id')::uuid
                                                            and not v.note_only_me
                                                            -- 2026120503: where grades wait for Return, a note waits too.
                                                            and (v.updated_at <= _at or not public._grade_return_holds(p_enrollment_id))))$a$,
             $a$                          || jsonb_build_object('note', _q->'notes'->(q.e->>'id'))$a$)
        ) as v(fn, find, with_)
    loop
        if _p.fn is distinct from _fn then
            if _new <> _def then execute _new; end if;
            _fn := _p.fn;
            _def := pg_get_functiondef(to_regprocedure(_fn));
            _new := _def;
        end if;
        continue when position(_p.with_ in _new) > 0;
        _hits := (length(_new) - length(replace(_new, _p.find, ''))) / length(_p.find);
        if _hits <> 1 then
            raise exception '% has % matches for the text to change, expected 1. Nothing was changed.', _p.fn, _hits;
        end if;
        _new := replace(_new, _p.find, _p.with_);
    end loop;
    if _new <> _def then execute _new; end if;
end
$patch$;

-- == Existing rows: each student is given what they are given today ==
do $rows$
declare
    _c uuid;
begin
    -- The classes' locks first, in id order, as the writers take them.
    for _c in
        select distinct e.course_id
          from grade_return g
          join enrollment e on e.id = g.enrollment_id
          join quiz_attempt t on t.enrollment_id = g.enrollment_id and t.assessment_id = g.assessment_id and t.marked is not null
         order by 1
    loop
        perform _grade_return_lock(_c);
    end loop;
    with x as (
        select g.enrollment_id, g.assessment_id, n.copy,
               -- Held for Return and returned: the copy the student is given, with the quiz as quiz_result shows it
               -- today (2026120503). Null for any other row (or a draft with no returned copy): its state stays.
               case when g.returned_at is not null and _grade_return_holds(g.enrollment_id) then
                   (case when g.is_draft then g.returned_copy else n.copy - 'quiz' end)
                   || case when t.marked_at <= g.returned_at then jsonb_build_object('quiz', jsonb_build_object(
                              'try', t.id, 'marked', t.marked, 'notes', coalesce((
                                  select jsonb_object_agg(v.question_id::text, v.note) from quiz_review v
                                   where v.attempt_id = t.id and v.note is not null and not v.note_only_me
                                     and v.updated_at <= g.returned_at), '{}'::jsonb)))
                           else '{}'::jsonb end
               end as given
          from grade_return g
          join quiz_attempt t on t.enrollment_id = g.enrollment_id and t.assessment_id = g.assessment_id and t.marked is not null
         cross join lateral (select _grade_copy(g.enrollment_id, g.assessment_id) as copy) n
         -- Not on a second run: every row this reaches then has the quiz in its working copy.
         where n.copy ? 'quiz' and not coalesce(g.working_copy ? 'quiz', false))
    update grade_return g
       set working_copy = x.copy,
           is_draft = g.is_draft or coalesce(x.given <> x.copy, false),
           returned_copy = coalesce(case when g.is_draft or x.given <> x.copy then x.given end, g.returned_copy)
      from x
     where g.enrollment_id = x.enrollment_id and g.assessment_id = x.assessment_id;
end
$rows$;

-- == Everything is as the header says ==
do $final$
declare
    _bad text[] := '{}';
    _f   record;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN after
            ('public._grade_copy(uuid,uuid)', 'bdb136d271ad936d633d7029fae91642', 's', 'service_role'),
            ('public._grade_copy_remap(jsonb,jsonb,jsonb,jsonb)', '0cc63b6bf2c7144b6ecc26309dc09530', 'i', 'service_role'),
            ('public.confirm_quiz(uuid,jsonb,uuid)', '89af92648ae27e06c17e44a5c43c4846', 'v', 'authenticated'),
            ('public.note_quiz_answer(uuid,uuid,text,boolean,uuid)', '29aa242c09d10f1389fa6240dded8329', 'v', 'authenticated'),
            ('student_submit.quiz_result(text,uuid,uuid,text)', '214618207d5f941083f2661864e69d22', 's', 'service_role')
            -- FINGERPRINTS-END
        ) as v(fn, after, vol, runs)
    loop
        if md5(pg_get_functiondef(to_regprocedure(_f.fn))) <> _f.after then
            _bad := _bad || (_f.fn || ' is not as tested');
        end if;
        if (select provolatile from pg_proc where oid = to_regprocedure(_f.fn)) <> _f.vol then
            _bad := _bad || (_f.fn || ' changed volatility');
        end if;
        if (select string_agg(w, ', ' order by w collate "C")
              from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                      from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                     where p.oid = to_regprocedure(_f.fn) and a.grantee <> p.proowner) x) is distinct from _f.runs then
            _bad := _bad || (_f.fn || ' is not run by whom it was');
        end if;
    end loop;
    if exists (select 1 from grade_return g
                 join quiz_attempt t on t.enrollment_id = g.enrollment_id and t.assessment_id = g.assessment_id and t.marked is not null
                where _grade_copy(g.enrollment_id, g.assessment_id) ? 'quiz'
                  and g.working_copy is distinct from _grade_copy(g.enrollment_id, g.assessment_id)) then
        _bad := _bad || 'a grade with a confirmed try has a working copy without it'::text;
    end if;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

commit;
