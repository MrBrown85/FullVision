-- A student's own total in a returned grade's copy (2026-12-05). Applied to live Dec 5 2026.
-- Slice G7 of the Quiz Answers Board build (docs/plans/quiz-board-build-plan.md), second file, after 2026120502
-- (G2, score.out_of) and 2026120503 (notes wait for Return). Colin, Dec 5: a student's score is out of their own
-- total (8 / 9, never 8 / 10): docs/decisions/2026-12-05-quiz-grading-math.md.
--
-- == What broke, and why this file ==
-- G2 gave a score its own total (score.out_of) but a grade's copy (Draft and Returned: grade_return.working_copy,
-- returned_copy, previous_copy, read by the student page and by held-grade reports) holds value, modifier, comment,
-- tags, criteria and checks only. So the student page could not read 8 / 9, and a change of the own total alone
-- (the same points, a new total) was no change to a returned grade: it did not make a draft or tell the student.
--
-- == What it changes ==
-- Each patched in place behind its live md5, one exact edit each, the edit found once or the file stops:
--   public._grade_copy                  the copy gains "out_of" (the score's own total), only on points work
--                                       (assessment.score_mode = 'points') with a score and a total over 0. A copy
--                                       with none is the copy it always was, byte for byte, so no existing grade
--                                       changes. A change of out_of alone now changes the copy, so the statement
--                                       trigger on score (it already sees every changed column) marks it.
--   public._grade_copy_in_use           the part the student page is given keeps out_of on points work, as it keeps value.
--   public._grade_copy_remap            keeps out_of when a criterion or check is re-pointed.
--   public.get_withdrawn_student_records  each score row gains out_of, so a withdrawn student's record is out of
--                                       their own total (teacher/cm-withdrawn.js already reads r.out_of).
-- No function is added or dropped; no signature, owner or grant changes.
--
-- == What it does to existing rows ==
-- Nothing is written. Live today: no score has an own total (the pre-check counts them), so no copy changes. The
-- file stops, with nothing changed, if any score with an own total has a grade_return row: its stored copies would
-- lack the total and its next save would read as a change; that needs a decision, not a silent one.
--
-- == What applying it accepts ==
-- student-submit passes the grade through (student_submit._returned_grade), so out_of reaches the student page
-- with no deploy for it; the edge function is redeployed for 2026120501's quiz routes and 2026120503's notes. The
-- released student page ignores an out_of it does not know. The released teacher app builds copies without out_of:
-- with a score that has one it would compare a copy with to a copy without, until it loads the new app; nothing
-- writes an own total before the quizCard switch is on.
--
-- == The checks it makes first ==
-- PostgreSQL 17; the running role owns the four functions; each is live's (md5 of pg_get_functiondef, public on the
-- search path) or, on a second run, as this file leaves it; no score with an own total has a grade_return row. Its
-- last step checks everything came out as written.
--
-- == What it does not depend on ==
-- Collation, locale, time zone (nothing is sorted, printed or parsed), version (guarded), search path (the file sets
-- its own and each function pins its own), the applying role (ownership is checked). No backslash and no non-ASCII
-- character is in the file.
--
-- == Locks ==
-- create or replace takes a short lock on each function. A call in flight is waited for up to five seconds; past
-- that the file stops with "lock timeout" and nothing is applied: run it again.
--
-- == How to apply ==
-- Only on the owner's OK, after 2026120501, 2026120502 and 2026120503. Tested on a throwaway PostgreSQL 17, ICU en-US
-- and C (local-test/sections/2026-12-05-quiz-own-total-copy.md).
--   0. local-test/quiz-own-total-copy-live-fingerprints.sql, read-only. Expected: no rows.
--   1. local-test/quiz-own-total-copy-live-precheck.sql, read-only. Expected: only the count rows, both 0.
--   2. This whole file as one migration named quiz_own_total_copy.
--   3. local-test/quiz-own-total-copy-live-postcheck.sql. Every row ok.
--   4. migrations/baseline/ in this pull request is as live will be after the apply.
-- Undo: local-test/quiz-own-total-copy-undo.sql puts the four functions back word for word; no row is touched.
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
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('public._grade_copy(uuid,uuid)', 'd6ae115df5d072e442a2a2a686e694f2', '77f76bb180db844fc54aaa93b3cfde2c'),
            ('public._grade_copy_in_use(jsonb,uuid)', 'befe9f034ce927b2abdf8c8825c402bd', '98aa8e4848203cde71dd22c9ecd48870'),
            ('public._grade_copy_remap(jsonb,jsonb,jsonb,jsonb)', '9c161107ce8c9b37c7f7b785f8359d2d', 'bf620b383ca4d2137a7a079cf49cdf5e'),
            ('public.get_withdrawn_student_records(uuid)', 'c0938a84a84fbff35e983a2138f69414', 'f0fcd70ecf38d2fdfd8dae40c60cdabf')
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
    if not exists (select 1 from pg_attribute where attrelid = to_regclass('public.score') and attname = 'out_of' and not attisdropped) then
        raise exception 'public.score has no out_of: apply 2026120502 first. Nothing was changed.';
    end if;
    if exists (select 1 from public.score s join public.grade_return g on g.enrollment_id = s.enrollment_id and g.assessment_id = s.assessment_id
                where s.out_of is not null) then
        raise exception 'A score with its own total has a grade_return row: its stored copies lack the total. Decide first. Nothing was changed.';
    end if;
end
$guard$;

-- == The edits ==
-- Each anchor must match once, or the file stops and nothing is changed. A function already as this file leaves it
-- (a second run: its text holds the marker) is left alone.
do $patch$
declare
    _p    record;
    _def  text;
    _hits int;
begin
    for _p in
        select * from (values
            ('public._grade_copy(uuid,uuid)',
             '          where k.enrollment_id = p_enrollment_id and k.assessment_id = p_assessment_id));',
             '          where k.enrollment_id = p_enrollment_id and k.assessment_id = p_assessment_id))' || chr(10)
             || '    -- 2026120504: a points score''s own total, only when it has one.' || chr(10)
             || '    || coalesce((select jsonb_build_object(''out_of'', s.out_of)' || chr(10)
             || '                   from score s join assessment a on a.id = s.assessment_id and a.score_mode = ''points''' || chr(10)
             || '                  where s.enrollment_id = p_enrollment_id and s.assessment_id = p_assessment_id' || chr(10)
             || '                    and s.value is not null and s.out_of > 0), ''{}''::jsonb);'),
            ('public._grade_copy_in_use(jsonb,uuid)',
             '         where a.id = p_assessment_id) end;',
             '         where a.id = p_assessment_id)' || chr(10)
             || '        -- 2026120504: the own total, where the value is kept (points, no rubric).' || chr(10)
             || '        || coalesce((select jsonb_build_object(''out_of'', (p_copy->>''out_of'')::numeric)' || chr(10)
             || '                       from assessment a' || chr(10)
             || '                      where a.id = p_assessment_id and a.rubric_id is null and a.score_mode = ''points''' || chr(10)
             || '                        and jsonb_typeof(p_copy->''out_of'') = ''number'' and p_copy->>''value'' is not null), ''{}''::jsonb) end;'),
            ('public._grade_copy_remap(jsonb,jsonb,jsonb,jsonb)',
             'from jsonb_array_elements_text(coalesce(p_copy->''checks'', ''[]''::jsonb)) x)) end;',
             'from jsonb_array_elements_text(coalesce(p_copy->''checks'', ''[]''::jsonb)) x))' || chr(10)
             || '        -- 2026120504: the own total stays.' || chr(10)
             || '        || case when jsonb_typeof(p_copy->''out_of'') = ''number'' then jsonb_build_object(''out_of'', p_copy->''out_of'') else ''{}''::jsonb end end;'),
            ('public.get_withdrawn_student_records(uuid)',
             '''score_mode'', a.score_mode, ''max_points'', a.max_points,',
             '''score_mode'', a.score_mode, ''max_points'', a.max_points, ''out_of'', sc.out_of,')
        ) as v(fn, find, with_)
    loop
        _def := pg_get_functiondef(to_regprocedure(_p.fn));
        if position(_p.with_ in _def) > 0 then
            continue;
        end if;
        _hits := (length(_def) - length(replace(_def, _p.find, ''))) / length(_p.find);
        if _hits <> 1 then
            raise exception '% has % matches for the text to change, expected 1. Nothing was changed.', _p.fn, _hits;
        end if;
        execute replace(_def, _p.find, _p.with_);
    end loop;
end
$patch$;

-- == Everything is as the header says ==
do $final$
declare
    _bad text[] := '{}';
    _f   record;
begin
    for _f in
        select * from (values
            ('public._grade_copy(uuid,uuid)', '77f76bb180db844fc54aaa93b3cfde2c', 's'),
            ('public._grade_copy_in_use(jsonb,uuid)', '98aa8e4848203cde71dd22c9ecd48870', 's'),
            ('public._grade_copy_remap(jsonb,jsonb,jsonb,jsonb)', 'bf620b383ca4d2137a7a079cf49cdf5e', 'i'),
            ('public.get_withdrawn_student_records(uuid)', 'f0fcd70ecf38d2fdfd8dae40c60cdabf', 's')
        ) as v(fn, after, vol)
    loop
        if md5(pg_get_functiondef(to_regprocedure(_f.fn))) <> _f.after then
            _bad := _bad || (_f.fn || ' is not as tested');
        end if;
        if (select provolatile from pg_proc where oid = to_regprocedure(_f.fn)) <> _f.vol then
            _bad := _bad || (_f.fn || ' changed volatility');
        end if;
        if has_function_privilege('anon', _f.fn, 'execute') or has_function_privilege('authenticated', _f.fn, 'execute') <> (_f.fn = 'public.get_withdrawn_student_records(uuid)') then
            _bad := _bad || (_f.fn || ' grants are not as they were');
        end if;
    end loop;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

commit;
