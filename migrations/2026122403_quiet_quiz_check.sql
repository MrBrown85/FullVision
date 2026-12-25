-- 2026122403_quiet_quiz_check.sql: the app's quiz check stops counting as a server error (2026-12-24).
-- Applied to gradebook-prod on 2026-12-24 as 20261225000406 quiet_quiz_check, on Colin's yes.
-- It deletes nothing, writes no row, and changes no grade and nothing a teacher or student sees.
--
-- == What broke, and why this file ==
-- The app asks each class once per page whether the server keeps quizzes: list_quiz about an id no assessment has
-- (_QUIZ_PROBE_ID, shared/data-quizzes.ts). "Not found" (P0002) meant yes, but PostgREST answers P0002 with HTTP 500, so
-- every such check was logged as a server error, about 30 a day, and hid the real ones. The check stays: it is how the
-- app knows to offer no quizzes when the server can't be reached (docs/plans/quizzes-parity.md, A15).
--
-- == What it changes ==
-- One line in public.list_quiz(uuid), after the signed-in check: asked about that one id, it answers as for an
-- assessment with no quiz (fv_private.quiz_json(null): the same keys, all empty). It reads no assessment, so it can give
-- nothing away. Every other id is answered or refused as before, and a signed-out caller is still refused.
--
-- What it does to existing rows: nothing. No row is written, moved or deleted.
--
-- == What open apps do with it ==
-- probeQuizzes (shared/data-quizzes.ts, both apps) takes no error, or P0002, as yes, and reads nothing else of the
-- answer. So a tab open on the old app works on, and no release is needed before or after.
--
-- == The checks it makes first ==
-- PostgreSQL 17; list_quiz is live's text or this file's; quiz_json is the text it was tested with; no assessment has
-- the id. After: list_quiz has the text it was tested with; a teacher may run it and a visitor may not.
--
-- == What it does not depend on ==
-- Collation, locale, time zone, version (17 only), search path. ASCII only. No table is changed and none is locked.
--
-- == How to apply ==
-- As its own migration named quiet_quiz_check, after local-test/quiet-quiz-check-live-fingerprints.sql gives no row.
-- Undo: local-test/quiet-quiz-check-undo.sql, which puts the function back as it was.
--
-- One transaction: all or nothing. Safe to run twice.

begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

-- == 1. The checks, before anything changes ==
do $guard$
declare
    _md5 text;
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure('public.list_quiz(uuid)'))), 'absent');
    if _md5 not in ('ea28e7fdf53f360eb2e7ca23ded1156d', 'df99f891948337bd5eebaf7b4b369e42') then
        raise exception 'public.list_quiz(uuid) is not the one this was written against (found %). Nothing was changed.', _md5;
    end if;
    _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure('fv_private.quiz_json(uuid)'))), 'absent');
    if _md5 <> 'dba6b553b4da4593c86be7f712101ea2' then
        raise exception 'fv_private.quiz_json(uuid) is not the one this was tested with (found %). Nothing was changed.', _md5;
    end if;
    if exists (select 1 from public.assessment where id = '00000000-0000-4000-8000-000000000000') then
        raise exception 'An assessment has the id the app checks with. Nothing was changed.';
    end if;
end
$guard$;

-- == 2. The one line ==
do $patch$
declare
    _old   constant text := $old$    if not fv_owns_assessment(p_assessment_id)
$old$;
    _new   constant text := $new$    if p_assessment_id = '00000000-0000-4000-8000-000000000000' then return fv_private.quiz_json(null); end if;   -- 2026122403
    if not fv_owns_assessment(p_assessment_id)
$new$;
    _def   text := pg_get_functiondef('public.list_quiz(uuid)'::regprocedure);
    _found int;
begin
    if position(_new in _def) > 0 then return; end if;   -- a second run
    _found := (length(_def) - length(replace(_def, _old, ''))) / length(_old);
    if _found <> 1 then
        raise exception 'list_quiz has the line to change % times, not 1. Nothing was changed.', _found;
    end if;
    execute replace(_def, _old, _new);
end
$patch$;

-- == The last check: as tested ==
do $final$
declare
    _fn  constant regprocedure := 'public.list_quiz(uuid)'::regprocedure;
    _md5 text := md5(pg_get_functiondef(_fn));
begin
    if _md5 <> 'df99f891948337bd5eebaf7b4b369e42' then
        raise exception 'list_quiz has md5 %, not the one it was tested with. Nothing was changed.', _md5;
    end if;
    if not has_function_privilege('authenticated', _fn, 'execute') or has_function_privilege('anon', _fn, 'execute') then
        raise exception 'list_quiz may not be run by a teacher, or may be by a visitor. Nothing was changed.';
    end if;
end
$final$;

commit;
