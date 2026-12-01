-- Undo for 2026113001_word_files.sql. Puts the database back as it was before the file.
--
-- It refuses, with nothing changed, while any original is kept (a row in submission_original): those are files
-- teachers can download, and their storage files would be left with nothing to delete them. Delete them first
-- through the app (Unsubmit), or decide to drop them, then run this again.
-- Writing a teacher handed in with add_student_writing stays: it is a submission with writing like a student's.
-- The three patched functions get their edits taken back, so each is again byte for byte as live had it. The bucket
-- is removed only if it is empty (Supabase removes a bucket's files only through the Storage API). Safe to run twice.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $refuse$
declare
    _n bigint := 0;
begin
    -- Counted through execute: on a second run, with the table gone, nothing names it.
    if to_regclass('public.submission_original') is not null then
        execute 'select count(*) from public.submission_original' into _n;
    end if;
    if _n > 0 then
        raise exception 'Originals are kept (submission_original has rows). Nothing was changed.';
    end if;
end
$refuse$;

do $unpatch$
declare
  _edits text[][] := array[
    -- function, text to find, replacement
    array['public._work_drop_expired(uuid)',
          '    get diagnostics _n = row_count;
    perform set_config(''fv.work_removal_reason'', '''', true);',
          '    get diagnostics _n = row_count;
    -- 2026113001: a Word file''s original not finished in two hours goes too (its trigger queues the file).
    delete from submission_original
     where course_id = p_course_id and status = ''uploading'' and started_at < now() - _work_hold();
    perform set_config(''fv.work_removal_reason'', '''', true);'],
    array['public._photo_keep_class(uuid,timestamp with time zone)',
          '        get diagnostics _pages = row_count;
',
          '        get diagnostics _pages = row_count;
        -- 2026113001: a Word file''s original goes with the pages, by the same rule.
        delete from submission_original o
         using submission s
         where s.id = o.submission_id and s.course_id = p_course_id and s.state = ''sent'' and o.started_at < _cutoff;
'],
    array['public.get_submission_writing(uuid)',
          '               ''given_rev'', c.given_rev,
',
          '               ''given_rev'', c.given_rev,
               -- 2026113001: the Word file it came from, when one is kept
               ''original_bytes'', (select o.bytes from submission_original o where o.submission_id = s.id and o.status = ''ready''),
']
  ];
  _fn   text;
  _def  text;
  _hits int;
  i     int;
begin
  for _fn in select distinct _edits[k][1] from generate_subscripts(_edits, 1) k loop
    _def := pg_get_functiondef(_fn::regprocedure);
    for i in 1 .. array_length(_edits, 1) loop
      if _edits[i][1] = _fn then
        _hits := (length(_def) - length(replace(_def, _edits[i][3], ''))) / length(_edits[i][3]);
        if _hits = 1 then
          _def := replace(_def, _edits[i][3], _edits[i][2]);
        elsif _hits <> 0 then
          raise exception '% has % matches for an edit to take back, expected 1. Nothing was changed.', _fn, _hits;
        end if;
      end if;
    end loop;
    execute _def;
  end loop;
end
$unpatch$;

drop function if exists public.add_student_writing(uuid, uuid, jsonb, text, uuid);
drop function if exists student_submit.original_start(text, uuid, uuid, bigint, text);
drop function if exists student_submit.original_finish(text, uuid, uuid, bigint, text, text);
drop function if exists student_submit.teacher_original_start(uuid, uuid, bigint);
drop function if exists student_submit.teacher_original_finish(uuid, uuid, bigint, text);
drop function if exists student_submit.teacher_original_link(uuid, uuid);
drop function if exists student_submit._original_begin(uuid, bigint, text);
drop function if exists student_submit._original_end(uuid, bigint, text);
drop function if exists student_submit._original_drop(uuid);
drop function if exists student_submit._original_mine(text, uuid, uuid);
drop function if exists student_submit._original_teachers(uuid, uuid);
drop function if exists student_submit.original_where(text, uuid, uuid, text);
drop function if exists student_submit.teacher_original_where(uuid, uuid);
drop function if exists student_submit._original_uploading(uuid);
drop table if exists public.submission_original;
drop function if exists public._submission_original_removed();
drop policy if exists fv_work_originals_closed on storage.objects;
delete from storage.buckets b
 where b.id = 'work-originals' and not exists (select 1 from storage.objects o where o.bucket_id = 'work-originals');
commit;
