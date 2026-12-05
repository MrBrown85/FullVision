-- Undo for migrations/2026120505_quiz_returned_copy.sql (2026-12-05). Not applied anywhere but a throwaway database.
--
-- Puts the six functions back word for word as live has them (each edit reversed, then checked against live's md5),
-- and takes "quiz" out of every stored copy. A draft that differs from its returned copy only in "quiz" is returned
-- again, as it was before the file: a quiz's marking or note alone is then no change to a grade. An open revision's
-- grade mark moves back with its working copy. quiz_result goes back to comparing times. No score, try, note or time
-- changes. On a database without the file it changes nothing; a second run changes nothing. It stops with nothing
-- changed if a function is neither live's nor the file's.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $undo$
declare
    _f    record;
    _p    record;
    _fn   text;
    _def  text;
    _new  text;
    _hits int;
    _md5  text;
    _c    uuid;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo
            ('public._grade_copy(uuid,uuid)', '77f76bb180db844fc54aaa93b3cfde2c', 'bdb136d271ad936d633d7029fae91642'),
            ('public._grade_copy_remap(jsonb,jsonb,jsonb,jsonb)', 'bf620b383ca4d2137a7a079cf49cdf5e', '0cc63b6bf2c7144b6ecc26309dc09530'),
            ('public.confirm_quiz(uuid,jsonb,uuid)', 'f7eb9fca29dfd3780aa1eb63d39ba25e', '33a12ff2fb7aedb0174eb78a951365ce'),
            ('public.note_quiz_answer(uuid,uuid,text,boolean,uuid)', '4fa22174eb40a48a0630e1b2f05f662a', '73b473a7f17623ea414865efb339c461'),
            ('public.save_quiz(uuid,jsonb,uuid)', 'b171e71680cf637a0a3631dea8af73e7', '412d387d0faec274502ac7100ef9180e'),
            ('student_submit.quiz_result(text,uuid,uuid,text)', 'cc857da0800cce5904b570e291db03a4', '214618207d5f941083f2661864e69d22')
            -- FINGERPRINTS-END
        ) as v(fn, before, after)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.before and _md5 <> _f.after then
            raise exception '% is neither live''s definition nor the file''s (md5 %). Nothing was changed.', _f.fn, _md5;
        end if;
    end loop;

    -- The classes' locks first, in id order, as the writers take them; then "quiz" out of the stored copies.
    for _c in
        select distinct e.course_id from grade_return g join enrollment e on e.id = g.enrollment_id
         where g.working_copy ? 'quiz' or g.returned_copy ? 'quiz' or g.previous_copy ? 'quiz'
         order by 1
    loop
        perform _grade_return_lock(_c);
    end loop;
    update revision_request r
       set grade_mark = md5(coalesce((g.working_copy - 'quiz')::text, ''))
      from grade_return g
     where g.enrollment_id = r.enrollment_id and g.assessment_id = r.assessment_id and r.state = 'open'
       and g.working_copy ? 'quiz' and r.grade_mark = md5(g.working_copy::text);
    update grade_return g
       set is_draft = g.is_draft and g.returned_copy - 'quiz' is distinct from g.working_copy - 'quiz',
           returned_copy = case when g.is_draft and g.returned_copy - 'quiz' is not distinct from g.working_copy - 'quiz'
                                then null else g.returned_copy - 'quiz' end,
           working_copy = g.working_copy - 'quiz',
           previous_copy = g.previous_copy - 'quiz'
     where g.working_copy ? 'quiz' or g.returned_copy ? 'quiz' or g.previous_copy ? 'quiz';

    -- Each edit of the file reversed (no two overlap), a function's together.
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
             $a$    perform 1 from quiz where assessment_id = p_assessment_id for key share;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;$a$,
             $a$    perform 1 from quiz where assessment_id = p_assessment_id for key share;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
    -- 2026120505: the class's lock, as every grade_return writer takes it: the piece's rows, then the class.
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
             $a$    perform 1 from quiz_question x where x.id = p_question_id and x.assessment_id = _t.assessment_id;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;$a$,
             $a$    perform 1 from quiz_question x where x.id = p_question_id and x.assessment_id = _t.assessment_id;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
    -- 2026120505: the class's lock, as every grade_return writer takes it: the piece's rows, then the class.
    perform _grade_return_lock_first(_t.course_id);$a$),
            ('public.note_quiz_answer(uuid,uuid,text,boolean,uuid)',
             $a$    _out := jsonb_build_object('review',$a$,
             $a$    -- 2026120505: a For the Student note is in the grade's copy.
    perform _grade_return_settle(_t.enrollment_id, _t.assessment_id);
    _out := jsonb_build_object('review',$a$),
            ('public.save_quiz(uuid,jsonb,uuid)',
             $a$    -- Left out: archived when an answer names it, else deleted with its key.
    update quiz_question q set archived_at = now(), position = null, updated_at = now()
     where q.assessment_id = p_assessment_id and q.archived_at is null and q.id <> all(_keep)
       and exists (select 1 from quiz_answer a where a.question_id = q.id);$a$,
             $a$    -- Left out: archived when an answer or a note names it (2026120505: a note the student was given stays in
    -- their grade's copy), else deleted with its key.
    update quiz_question q set archived_at = now(), position = null, updated_at = now()
     where q.assessment_id = p_assessment_id and q.archived_at is null and q.id <> all(_keep)
       and (exists (select 1 from quiz_answer a where a.question_id = q.id)
            or exists (select 1 from quiz_review v where v.question_id = q.id and v.note is not null));$a$),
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
        continue when position(_p.with_ in _new) = 0;
        _hits := (length(_new) - length(replace(_new, _p.with_, ''))) / length(_p.with_);
        if _hits <> 1 then
            raise exception '% has % matches for the text to put back, expected 1. Nothing was changed.', _p.fn, _hits;
        end if;
        _new := replace(_new, _p.with_, _p.find);
    end loop;
    if _new <> _def then execute _new; end if;

    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo-after
            ('public._grade_copy(uuid,uuid)', '77f76bb180db844fc54aaa93b3cfde2c'),
            ('public._grade_copy_remap(jsonb,jsonb,jsonb,jsonb)', 'bf620b383ca4d2137a7a079cf49cdf5e'),
            ('public.confirm_quiz(uuid,jsonb,uuid)', 'f7eb9fca29dfd3780aa1eb63d39ba25e'),
            ('public.note_quiz_answer(uuid,uuid,text,boolean,uuid)', '4fa22174eb40a48a0630e1b2f05f662a'),
            ('public.save_quiz(uuid,jsonb,uuid)', 'b171e71680cf637a0a3631dea8af73e7'),
            ('student_submit.quiz_result(text,uuid,uuid,text)', 'cc857da0800cce5904b570e291db03a4')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        if md5(pg_get_functiondef(to_regprocedure(_f.fn))) <> _f.md5 then
            raise exception '% did not go back to live''s definition. Nothing was changed.', _f.fn;
        end if;
    end loop;
end
$undo$;

commit;
