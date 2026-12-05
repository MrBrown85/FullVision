-- Undo for migrations/2026120507_quiz_bundle_dropped.sql (2026-12-05). Deletes nothing: no row was written.
-- It drops the three triggers and puts get_class_bundle back byte for byte (its live md5, migrations/baseline),
-- by taking the file's one edit out. Safe to run twice, and on a database the file never touched. It stops with
-- nothing changed if get_class_bundle is neither live's nor as the file leaves it.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $undo$
declare
    _def   text := pg_get_functiondef(to_regprocedure('public.get_class_bundle(uuid,bigint)'));
    _md5   text := md5(pg_get_functiondef(to_regprocedure('public.get_class_bundle(uuid,bigint)')));
    _at    int;
    _end   int;
    _tail  text := ' and v.reason is null) w)';
begin
    -- FINGERPRINTS-BEGIN undo
    if _md5 = '9f9e33b40a8761d6573f8c785bf58831' then
        return;  -- live's already
    end if;
    if _md5 <> '86c3e4f0cb2a4da8c3f6fd39fed5365e' then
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

drop trigger if exists course_sync_cursor_quiz_question_gradebook on public.quiz_question;
drop trigger if exists course_sync_cursor_quiz_answer_gradebook on public.quiz_answer;
drop trigger if exists course_sync_cursor_quiz_review_gradebook on public.quiz_review;

commit;
