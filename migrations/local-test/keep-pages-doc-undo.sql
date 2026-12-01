-- Undo for 2026120106_keep_pages_doc.sql. Puts the database back as it was before the file.
--
-- It refuses, with nothing changed, while a .doc or Pages file is kept (a row in submission_original whose kind is
-- not docx): those are work handed in, and their names would break the table's check put back. Delete
-- them first through the app (Unsubmit), or decide to drop them, then run this again. Kept Word files (docx) stay.
-- The five patched functions get their edits taken back, so each is again byte for byte as live had it; the
-- bucket takes the Word type only again; the path check is 2026113001's again.
-- Safe to run twice. (Built from the migration's own edits.)
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $refuse$
declare
    _n bigint := 0;
begin
    select count(*) into _n from public.submission_original where split_part(path, '.', 2) <> 'docx';
    if _n > 0 then
        raise exception '.doc or Pages files are kept (submission_original has rows of those kinds). Nothing was changed.';
    end if;
end
$refuse$;

do $unpatch$
declare
  _edits text[][] := array[
    -- function, text to find, replacement
    array['student_submit._send_begin(text,text,uuid,uuid,jsonb,text,text,uuid,integer)',
          '    if p_draft_rev is null or p_pages is distinct from ''[]''::jsonb then
        perform public._work_check_pages(p_pages);',
          '    -- 2026120106: so may a send of a kept file alone, which file_start says for its own transaction.
    if (p_draft_rev is null and current_setting(''fv.send_kept_file'', true) is distinct from ''on'')
       or p_pages is distinct from ''[]''::jsonb then
        perform public._work_check_pages(p_pages);'],
    array['public._work_check_send_files(uuid,jsonb)',
          '    if p_files = ''[]''::jsonb and exists (select 1 from submission_writing w where w.submission_id = p_submission_id) then',
          '    if p_files = ''[]''::jsonb and exists (select 1 from submission_writing w where w.submission_id = p_submission_id) then
        return;
    end if;
    -- 2026120106: nor for a send holding a ready kept file (a .doc or Pages file sent alone).
    if p_files = ''[]''::jsonb and exists (select 1 from submission_original o
                                            where o.submission_id = p_submission_id and o.status = ''ready'' and split_part(o.path, ''.'', 2) <> ''docx'') then'],
    array['public._submission_json(uuid)',
          '                             from submission_writing sw where sw.submission_id = s.id),
',
          '                             from submission_writing sw where sw.submission_id = s.id),
               -- 2026120106: a .doc or Pages file handed in and kept as it is, for the teacher to download
               ''kept'', (select jsonb_build_object(''kind'', split_part(o.path, ''.'', 2), ''bytes'', o.bytes) from submission_original o
                          where o.submission_id = s.id and o.status = ''ready'' and split_part(o.path, ''.'', 2) <> ''docx''),
'],
    array['student_submit.work(text,uuid,text)',
          '                                   ''writing'', (select sw.chars from submission_writing sw where sw.submission_id = s.id),
',
          '                                   ''writing'', (select sw.chars from submission_writing sw where sw.submission_id = s.id),
                                   -- 2026120106: a .doc or Pages file sent alone: its kind, or null
                                   ''kept'', (select split_part(o.path, ''.'', 2) from submission_original o
                                             where o.submission_id = s.id and o.status = ''ready'' and split_part(o.path, ''.'', 2) <> ''docx''),
'],
    array['student_submit.teacher_original_link(uuid,uuid)',
          '''path'', o.path, ''bytes'', o.bytes,',
          '''path'', o.path, ''bytes'', o.bytes, ''kind'', split_part(o.path, ''.'', 2),']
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

drop function if exists student_submit.file_start(text, uuid, uuid, text, text, bigint, text, text, uuid, text);
drop function if exists student_submit.file_where(text, uuid, uuid, text);
drop function if exists student_submit.file_finish(text, uuid, uuid, bigint, text, text);
drop function if exists student_submit._kept_room(uuid, uuid, uuid, bigint);
alter table public.submission_original drop constraint if exists submission_original_path_shape;
alter table public.submission_original
    add constraint submission_original_path_shape check (path = course_id::text || '/' || submission_id::text || '.docx');
update storage.buckets
   set allowed_mime_types = array['application/vnd.openxmlformats-officedocument.wordprocessingml.document']
 where id = 'work-originals'
   and allowed_mime_types is distinct from array['application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
commit;
