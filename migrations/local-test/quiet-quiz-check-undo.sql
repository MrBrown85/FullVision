-- Undoes migrations/2026122403_quiet_quiz_check.sql: list_quiz as it was, so the app's quiz check is refused again
-- (which the app still takes as yes). It changes no row. Safe to run twice.

begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $undo$
declare
    _old constant text := $old$    if not fv_owns_assessment(p_assessment_id)
$old$;
    _new constant text := $new$    if p_assessment_id = '00000000-0000-4000-8000-000000000000' then return fv_private.quiz_json(null); end if;   -- 2026122403
    if not fv_owns_assessment(p_assessment_id)
$new$;
    _def text := pg_get_functiondef('public.list_quiz(uuid)'::regprocedure);
begin
    if md5(_def) not in ('ea28e7fdf53f360eb2e7ca23ded1156d', 'df99f891948337bd5eebaf7b4b369e42') then
        raise exception 'list_quiz has been changed since (found %). Nothing was changed.', md5(_def);
    end if;
    if position(_new in _def) > 0 then execute replace(_def, _new, _old); end if;
    if md5(pg_get_functiondef('public.list_quiz(uuid)'::regprocedure)) <> 'ea28e7fdf53f360eb2e7ca23ded1156d' then
        raise exception 'list_quiz did not come back as it was. Nothing was changed.';
    end if;
end
$undo$;

commit;
