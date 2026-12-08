-- Undo for migrations/2026120507_quiz_bundle_dropped.sql (2026-12-05). Deletes nothing: no row was written.
-- It drops the six triggers and puts get_class_bundle, review_quiz_answer, student_submit.page, save_quiz,
-- set_quiz_question_for_everyone and _assessment_draft_guard back byte for byte (their live md5s,
-- migrations/baseline), by taking the file's edits to each out. Safe to run twice, and on a database the file never
-- touched. It stops with nothing changed if any of the six is neither live's nor as the file leaves it.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $undo$
declare
    _def   text := pg_get_functiondef(to_regprocedure('public.get_class_bundle(uuid,bigint)'));
    _md5   text := md5(pg_get_functiondef(to_regprocedure('public.get_class_bundle(uuid,bigint)')));
    _at    int;
    _end   int;
    _tail  text := $a$ and sc.status in ('NS', 'EXC'))) w)$a$;
begin
    -- FINGERPRINTS-BEGIN undo
    if _md5 = '9f9e33b40a8761d6573f8c785bf58831' then
        return;  -- live's already
    end if;
    if _md5 <> '34f907b4d3dc6f442f37e4f82267fd55' then
    -- FINGERPRINTS-END
        raise exception 'get_class_bundle is neither live''s nor as 2026120507 leaves it (md5 %). Nothing was changed.', _md5;
    end if;
    -- The edit: from the comma after students_see_factored to the end of quiz_assessing's subquery.
    _at := position($a$asm.students_see_factored,$a$ in _def) + length('asm.students_see_factored');
    _end := position(_tail in _def) + length(_tail);
    execute left(_def, _at - 1) || substr(_def, _end);
    if md5(pg_get_functiondef(to_regprocedure('public.get_class_bundle(uuid,bigint)'))) <> '9f9e33b40a8761d6573f8c785bf58831' then
        raise exception 'get_class_bundle did not come back as live''s. Nothing was changed.';
    end if;
end
$undo$;

do $undo$
declare
    _sig   text := 'public.review_quiz_answer(uuid,uuid,text,numeric,uuid)';
    _def   text := pg_get_functiondef(to_regprocedure(_sig));
    _md5   text := md5(pg_get_functiondef(to_regprocedure(_sig)));
    _edit  text := $a$
    -- 2026120507: the class's lock before the row, as note_quiz_answer takes it (the quiz_review trigger takes it too).
    perform _grade_return_lock_first((select a.course_id from assessment a where a.id = _t.assessment_id));$a$;
begin
    -- FINGERPRINTS-BEGIN undo-review
    if _md5 = '2ce2ba55fc43a4d312e5023b589a195b' then
        return;  -- live's already
    end if;
    if _md5 <> '387dae89b22a94ae607f54ee8d18c96c' then
    -- FINGERPRINTS-END
        raise exception 'review_quiz_answer is neither live''s nor as 2026120507 leaves it (md5 %). Nothing was changed.', _md5;
    end if;
    execute replace(_def, _edit, '');
    if md5(pg_get_functiondef(to_regprocedure(_sig))) <> '2ce2ba55fc43a4d312e5023b589a195b' then
        raise exception 'review_quiz_answer did not come back as live''s. Nothing was changed.';
    end if;
end
$undo$;

do $undo$
declare
    _sig   text := 'student_submit.page(text,uuid,text)';
    _def   text := pg_get_functiondef(to_regprocedure(_sig));
    _md5   text := md5(pg_get_functiondef(to_regprocedure(_sig)));
    _edit  text := $a$
                           -- 2026120507: a quiz piece's points dropped for everyone, as get_class_bundle sends them.
                           'quiz_dropped_points', (select sum(q.points) from public.quiz_question q
                                                    where q.assessment_id = a.id and q.archived_at is null
                                                      and q.for_everyone = 'dropped'),$a$;
begin
    -- FINGERPRINTS-BEGIN undo-page
    if _md5 = 'b7a634670f440fb67b6470a2c94f8154' then
        return;  -- live's already
    end if;
    if _md5 <> '446c4bba14ce21ba775f453fa6b4ed34' then
    -- FINGERPRINTS-END
        raise exception 'student_submit.page is neither live''s nor as 2026120507 leaves it (md5 %). Nothing was changed.', _md5;
    end if;
    execute replace(_def, _edit, '');
    if md5(pg_get_functiondef(to_regprocedure(_sig))) <> 'b7a634670f440fb67b6470a2c94f8154' then
        raise exception 'student_submit.page did not come back as live''s. Nothing was changed.';
    end if;
end
$undo$;

do $undo$
declare
    _e    record;
    _md5  text;
    _def  text;
begin
    for _e in
        select * from (values
            -- FINGERPRINTS-BEGIN undo-lock-first
            ('public.save_quiz(uuid,jsonb,uuid)', '120f34d32d38203d2259d8df0078afe4', '450b803d67b609db84966c21a7af3fe7'),
            ('public.set_quiz_question_for_everyone(uuid,text,uuid)', 'c40080474dd74123ff4d3247142ab784', 'bf5e7f9eff36a09e330e5fe3ff8fa3b8'),
            ('public._assessment_draft_guard()', '5d9bedb5d58db88a59471b836ce6991c', '31eca49f234aab74ef77949c0eba75b5')
            -- FINGERPRINTS-END
        ) as v(sig, live, becomes)
    loop
        _md5 := md5(pg_get_functiondef(to_regprocedure(_e.sig)));
        continue when _md5 = _e.live;  -- live's already
        if _md5 <> _e.becomes then
            raise exception '% is neither live''s nor as 2026120507 leaves it (md5 %). Nothing was changed.', _e.sig, _md5;
        end if;
        -- The file's edits, each taken out whole.
        _def := replace(replace(replace(pg_get_functiondef(to_regprocedure(_e.sig)),
            $a$
        -- 2026120507: the class's lock after the quiz's row, before any question (the quiz_question triggers take it).
        perform _grade_return_lock_first((select a.course_id from assessment a where a.id = p_assessment_id));$a$, ''),
            $a$
    -- 2026120507: the class's lock after the quiz's row, before any competency or question.
    perform _grade_return_lock_first((select a.course_id from assessment a where a.id = p_assessment_id));$a$, ''),
            $a$
    -- 2026120507: the class's lock before the question's row (the quiz_question triggers take it).
    perform _grade_return_lock_first((select a.course_id from assessment a where a.id = _a));$a$, '');
        _def := replace(_def, $a$    -- 2026120507: the piece's quiz row first. save_quiz holds that row, then takes the class's lock; an
    -- Unassign that moves the due date past the quiz's Until day updates the row after this (assessment_due_moves_quiz).
    perform 1 from quiz where assessment_id = new.id for no key update;
$a$, '');
        execute _def;
        if md5(pg_get_functiondef(to_regprocedure(_e.sig))) <> _e.live then
            raise exception '% did not come back as live''s. Nothing was changed.', _e.sig;
        end if;
    end loop;
end
$undo$;

drop trigger if exists course_sync_cursor_quiz_question_gradebook on public.quiz_question;
drop trigger if exists course_sync_cursor_quiz_question_gone_gradebook on public.quiz_question;
drop trigger if exists course_sync_cursor_quiz_answer_gradebook on public.quiz_answer;
drop trigger if exists course_sync_cursor_quiz_review_gradebook on public.quiz_review;
drop trigger if exists course_sync_cursor_quiz_review_rows_gradebook on public.quiz_review;  -- as a draft of this file named it
drop trigger if exists course_sync_cursor_quiz_review_added_gradebook on public.quiz_review;
drop trigger if exists course_sync_cursor_quiz_review_gone_gradebook on public.quiz_review;

commit;
