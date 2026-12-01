-- Missing Counts as 0 (2026-11-30). NOT APPLIED. Apply only on the owner's OK.
-- Class Settings > Grading gains a switch, Missing Counts as 0, on by default. On is today's math: work the
-- teacher marks Missing counts as 0 in the course % (and as a 0 level in a Letter class). Off, the work
-- still reads Missing everywhere a teacher, student or family sees it (the gradebook's M, Missing and Late,
-- the student cards, the Missing Work report block, the comment), but it leaves the course % and the column
-- averages alone, as ungraded work does. Colin, 2026-11-30: "Missing counts as zero, but ungraded does not.
-- This is how teachers use the system", then, on a switch for teachers who give no zeros, "i agree with you".
-- DECISIONS "Missing Counts as 0 (2026-11-30)".
--
-- == What it adds ==
--   public.course.missing_counts_zero boolean not null default true.
--
-- == What it changes that exists ==
--   update_course        takes missing_counts_zero in its patch; a JSON null reads as true.
--   duplicate_course     copies it.
--   import_json_restore  reads it from a backup's course row; a backup made before this file has none and
--                        reads as true (today's math).
--   student_submit.page  sends it with the class's other calculation columns, so a student's My Learning
--                        works the course % out as the teacher's app does. The student-submit edge function
--                        passes only the columns it names (LEARNING_COURSE in card-routes.ts): until the edge
--                        function from this pull request is deployed, a student in a class with the switch
--                        off sees Missing as 0 on My Learning. Deploy it with the release.
-- get_class_bundle returns the whole course row (to_jsonb), so it needs no change; course already has its
-- sync-cursor trigger, so a change reaches the teacher's other devices.
-- Each function is patched in place behind its live md5 (migrations/baseline/function-md5.txt), by exact
-- edits that must each be found once.
--
-- == What it does to existing rows ==
-- Nothing but the new column: every class reads true (a constant default, stored once; no row is rewritten,
-- no sync cursor moves, no grade changes).
--
-- == What applying it accepts ==
-- A browser still on the old app ignores the new key in the bundle and keeps counting Missing as 0. A save
-- from the old app sends no missing_counts_zero, so it keeps what is stored. A backup made before this file,
-- restored over a class with the switch off, turns it back on, as it puts back every other grading setting.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless the server is PostgreSQL 17, the running role owns public.course,
-- and each of the four functions is the one it was tested against or, on a second run, as this file leaves
-- it. Its last step checks the column and all four functions came out as written.
--
-- == What it does not depend on ==
-- Collation, locale, time zone, search path and the applying role: the edits are exact text, the file sets
-- its own search path, the owner is checked. No backslash and no non-ASCII character is in the file.
--
-- == Locks ==
-- public.course, share row exclusive, held to commit, for a moment; it waits up to five seconds for a save in
-- flight, then stops with "lock timeout" and nothing applied: run it again. One transaction.
--
-- == How to apply ==
-- Tested on a throwaway PostgreSQL 17, ICU en-US, rebuilt from migrations/baseline (local-test/README.md,
-- "Missing Counts as 0").
--   1. This whole file as one migration named missing_counts_zero.
--   2. docs/schema.generated.sql and migrations/baseline/ are refreshed from live (docs/database-rebuild.md).
-- Undo: local-test/missing-counts-zero-undo.sql puts the four functions back and drops the column.
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

lock table public.course in share row exclusive mode;

do $guard$
declare
    _f   record;
    _md5 text;
    _me  oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    if (select relowner from pg_class where oid = to_regclass('public.course')) is distinct from _me then
        raise exception 'Run this as the owner of public.course (% is not). Nothing was changed.', current_user;
    end if;
    for _f in
        select * from (values
            -- live (migrations/baseline/function-md5.txt, 2026-11-29), then as this file leaves it
            ('public.update_course(uuid,jsonb)',
                '3d391cf6046f55d0079dcf8b6bb590b1', '1d85f18bb29110fa14bc1348b9ecad31'),
            ('public.duplicate_course(uuid,uuid)',
                '07496e59952ea9fddc55373e21322b09', '2078ac1d5b3731744190d8c2ea47ea36'),
            ('public.import_json_restore(jsonb,uuid)',
                '1c23aac8893f1c47a5b8f840f0e4648b', '8e6cb995bd0f6663854f29341040a742'),
            ('student_submit.page(text,uuid,text)',
                '0caa34be2c4c9f26f36a6776664d1bfa', 'aebe846a03a11cc282453f3de93de2f8')
        ) as t(fn, live, done)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.live and _md5 <> _f.done then
            raise exception '% is not the version this file was tested against (md5 %). Nothing was changed.', _f.fn, _md5;
        end if;
    end loop;
end
$guard$;

alter table public.course
    add column if not exists missing_counts_zero boolean not null default true;
comment on column public.course.missing_counts_zero is
    'True: work marked Missing counts as 0 in the course % (and as a 0 level in a Letter class). False: it still reads Missing but counts for nothing, as ungraded work does.';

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
        ) as t(n, fn, old_text, new_text)
        order by n
    loop
        _def := pg_get_functiondef(to_regprocedure(_e.fn));
        -- A second run: the edit is already there.
        _done := position(_e.new_text in _def) > 0;
        continue when _done;
        if (length(_def) - length(replace(_def, _e.old_text, ''))) / length(_e.old_text) <> 1 then
            raise exception 'Edit % to % is not found exactly once. Nothing was changed.', _e.n, _e.fn;
        end if;
        _new := replace(_def, _e.old_text, _e.new_text);
        execute _new;
    end loop;
end
$patch$;

-- Everything came out as written.
do $post$
declare
    _f   record;
    _md5 text;
begin
    if not exists (select 1 from information_schema.columns
                    where table_schema = 'public' and table_name = 'course' and column_name = 'missing_counts_zero'
                      and data_type = 'boolean' and is_nullable = 'NO' and column_default = 'true') then
        raise exception 'course.missing_counts_zero did not come out as written.';
    end if;
    for _f in
        select * from (values
            ('public.update_course(uuid,jsonb)', '1d85f18bb29110fa14bc1348b9ecad31'),
            ('public.duplicate_course(uuid,uuid)', '2078ac1d5b3731744190d8c2ea47ea36'),
            ('public.import_json_restore(jsonb,uuid)', '8e6cb995bd0f6663854f29341040a742'),
            ('student_submit.page(text,uuid,text)', 'aebe846a03a11cc282453f3de93de2f8')
        ) as t(fn, done)
    loop
        _md5 := md5(pg_get_functiondef(to_regprocedure(_f.fn)));
        if _md5 <> _f.done then
            raise exception '% did not come out as written (md5 %).', _f.fn, _md5;
        end if;
    end loop;
end
$post$;

commit;
