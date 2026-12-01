-- Undo for migrations/2026113001_missing_counts_zero.sql. Puts update_course, duplicate_course,
-- import_json_restore and student_submit.page back exactly as live had them (their md5s in
-- migrations/baseline/function-md5.txt) and drops course.missing_counts_zero. Every class goes back to
-- counting Missing as 0. Safe to run twice. Tested on the same throwaway PostgreSQL 17 (local-test/README.md).
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

lock table public.course in share row exclusive mode;

do $patch$
declare
    _def text;
    _new text;
    _done boolean;
    -- One exact edit: the old text must be in the definition exactly once.
    _e record;
begin
    for _e in
        select * from (values
            -- update_course: the patch key, after courses_count_equally's.
            (1, 'public.update_course(uuid,jsonb)',
$o$        courses_count_equally = case when p_patch ? 'courses_count_equally'
                                then coalesce((p_patch->>'courses_count_equally')::boolean, false)
                                else courses_count_equally end,$o$,
$n$        courses_count_equally = case when p_patch ? 'courses_count_equally'
                                then coalesce((p_patch->>'courses_count_equally')::boolean, false)
                                else courses_count_equally end,
        missing_counts_zero = case when p_patch ? 'missing_counts_zero'
                                then coalesce((p_patch->>'missing_counts_zero')::boolean, true)
                                else missing_counts_zero end,$n$),
            -- duplicate_course: the insert's column list, then its select list.
            (2, 'public.duplicate_course(uuid,uuid)',
$o$folders_count_as_one, courses_count_equally, return_grades)$o$,
$n$folders_count_as_one, courses_count_equally, missing_counts_zero, return_grades)$n$),
            (3, 'public.duplicate_course(uuid,uuid)',
$o$folders_count_as_one, courses_count_equally, return_grades
    from course where id = p_src_id;$o$,
$n$folders_count_as_one, courses_count_equally, missing_counts_zero, return_grades
    from course where id = p_src_id;$n$),
            -- import_json_restore: the column list, the value, and the update on conflict.
            (4, 'public.import_json_restore(jsonb,uuid)',
$o$courses_count_equally, student_page_enabled, return_grades)$o$,
$n$courses_count_equally, missing_counts_zero, student_page_enabled, return_grades)$n$),
            (5, 'public.import_json_restore(jsonb,uuid)',
$o$                coalesce((_row->>'courses_count_equally')::boolean, false),$o$,
$n$                coalesce((_row->>'courses_count_equally')::boolean, false),
                coalesce((_row->>'missing_counts_zero')::boolean, true),$n$),
            (6, 'public.import_json_restore(jsonb,uuid)',
$o$          courses_count_equally=excluded.courses_count_equally,$o$,
$n$          courses_count_equally=excluded.courses_count_equally,
          missing_counts_zero=excluded.missing_counts_zero,$n$),
            -- student_submit.page: with the class's other calculation columns.
            (7, 'student_submit.page(text,uuid,text)',
$o$                       'courses_count_equally', _course.courses_count_equally,$o$,
$n$                       'courses_count_equally', _course.courses_count_equally,
                       'missing_counts_zero', _course.missing_counts_zero,$n$)
        ) as t(n, fn, new_text, old_text)
        order by n desc
    loop
        _def := pg_get_functiondef(to_regprocedure(_e.fn));
        -- A second run: the edit is already gone.
        _done := position(_e.old_text in _def) = 0 and position(_e.new_text in _def) > 0;
        continue when _done;
        if (length(_def) - length(replace(_def, _e.old_text, ''))) / length(_e.old_text) <> 1 then
            raise exception 'Edit % to % is not found exactly once. Nothing was changed.', _e.n, _e.fn;
        end if;
        _new := replace(_def, _e.old_text, _e.new_text);
        execute _new;
    end loop;
end
$patch$;

alter table public.course drop column if exists missing_counts_zero;

do $post$
declare
    _f record;
begin
    for _f in
        select * from (values
            ('public.update_course(uuid,jsonb)', '3d391cf6046f55d0079dcf8b6bb590b1'),
            ('public.duplicate_course(uuid,uuid)', '07496e59952ea9fddc55373e21322b09'),
            ('public.import_json_restore(jsonb,uuid)', '1c23aac8893f1c47a5b8f840f0e4648b'),
            ('student_submit.page(text,uuid,text)', '0caa34be2c4c9f26f36a6776664d1bfa')
        ) as t(fn, live)
    loop
        if md5(pg_get_functiondef(to_regprocedure(_f.fn))) <> _f.live then
            raise exception '% did not go back to live''s version.', _f.fn;
        end if;
    end loop;
end
$post$;

commit;
