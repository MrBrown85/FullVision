-- Undo for migrations/2026120507_quiz_bundle_dropped.sql (2026-12-05). Deletes nothing: no row was written.
-- It drops the five triggers and puts get_class_bundle, review_quiz_answer and student_submit.page back byte for byte
-- (their live md5s, migrations/baseline), by taking the file's edit to each out. Safe to run twice, and on a database
-- the file never touched. It stops with nothing changed if any of the three is neither live's nor as the file leaves
-- it.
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

drop trigger if exists course_sync_cursor_quiz_question_gradebook on public.quiz_question;
drop trigger if exists course_sync_cursor_quiz_question_gone_gradebook on public.quiz_question;
drop trigger if exists course_sync_cursor_quiz_answer_gradebook on public.quiz_answer;
drop trigger if exists course_sync_cursor_quiz_review_gradebook on public.quiz_review;
drop trigger if exists course_sync_cursor_quiz_review_rows_gradebook on public.quiz_review;

commit;
