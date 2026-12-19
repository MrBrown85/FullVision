-- 2026121901_keep_office_files.sql: PowerPoint, Excel, Keynote and Numbers files handed in as they are.
--
-- == What broke, and why this file ==
-- A student could not hand in a PowerPoint or Excel file: the page took photos, PDFs and Word files only, and a
-- slideshow or spreadsheet had to be saved as a PDF first, losing what made it one. Colin, Dec 19 2026: "student should be able to submit powerpoint files and excel docs as well. they don't need to
-- convert to anything." 2026120106 kept a .doc or Pages file whole for the teacher to download, sent alone with no
-- pages and no writing (Send Just the File). This takes six more kinds the same way: .pptx and .ppt, .xlsx and .xls,
-- and Apple's .key and .numbers beside .pages. Nothing else changes: every other function already reads a kept
-- file's kind from its name (split_part(path, '.', 2)): file_where, file_finish, work's sent.kept,
-- _submission_json's kept, teacher_original_link.
--
--   1. The bucket work-originals also takes the six types. Still 20 MB.
--   2. submission_original's name check takes the six endings.
--   3. student_submit.file_start takes the six kinds.
--
-- The edge function (supabase/functions/_shared/kept-file-check.ts) checks each file's bytes before it is handed
-- in: an OLE file with a PowerPoint Document or Workbook stream and no macro storage, a zip with
-- [Content_Types].xml and ppt/presentation.xml or xl/workbook.xml and no vbaProject.bin, or an Apple zip as Pages.
-- It must be deployed after this, and only then can a page offer the new kinds; a page that offers them first
-- gets "kind must be ..." back and says the file didn't send.
--
-- What it does to existing rows: none. One bucket row's allowed types gain six; the name check is replaced by one
-- every existing row still meets (it takes the same three endings and six more).
--
-- Applied to live on Dec 19 2026 through apply_migration, which ran it as one transaction.
--
-- Undo: the three statements below with the 2026120106 values (the bucket's three types, the three endings, and
-- p_kind not in ('doc', 'pages')), once no row's path ends with one of the six.

begin;
set local lock_timeout = '5s';

-- == 1. The bucket ==
update storage.buckets
   set allowed_mime_types = array[
         'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
         'application/msword', 'application/vnd.apple.pages',
         'application/vnd.openxmlformats-officedocument.presentationml.presentation',
         'application/vnd.ms-powerpoint',
         'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
         'application/vnd.ms-excel',
         'application/vnd.apple.keynote', 'application/vnd.apple.numbers']
 where id = 'work-originals';

-- == 2. A kept file's name ends with its kind ==
do $check$
declare
  _name text;
begin
  select c.conname into strict _name
    from pg_constraint c
   where c.conrelid = 'public.submission_original'::regclass and c.contype = 'c'
     and pg_get_constraintdef(c.oid) like '%''.pages''::text%';
  execute format('alter table public.submission_original drop constraint %I', _name);
  execute format($a$alter table public.submission_original add constraint %I
    check (path = any (array[
      course_id::text || '/' || submission_id::text || '.docx',
      course_id::text || '/' || submission_id::text || '.doc',
      course_id::text || '/' || submission_id::text || '.pages',
      course_id::text || '/' || submission_id::text || '.pptx',
      course_id::text || '/' || submission_id::text || '.ppt',
      course_id::text || '/' || submission_id::text || '.xlsx',
      course_id::text || '/' || submission_id::text || '.xls',
      course_id::text || '/' || submission_id::text || '.key',
      course_id::text || '/' || submission_id::text || '.numbers']))$a$, _name);
end
$check$;

-- == 3. file_start takes the six kinds: its body as it is, with the one check changed ==
do $patch$
declare
  _fn regprocedure := 'student_submit.file_start(text,uuid,uuid,text,text,bigint,text,text,uuid,text)';
  _old text := '    if p_kind is null or p_kind not in (''doc'', ''pages'') then
        raise exception ''kind must be doc or pages'' using errcode = ''22023'';';
  _new text := '    -- 2026121901: PowerPoint, Excel, Keynote and Numbers too.
    if p_kind is null or p_kind not in (''doc'', ''pages'', ''pptx'', ''ppt'', ''xlsx'', ''xls'', ''key'', ''numbers'') then
        raise exception ''kind must be doc, pages, pptx, ppt, xlsx, xls, key or numbers'' using errcode = ''22023'';';
  _def text := pg_get_functiondef(_fn);
begin
  if position('2026121901' in _def) > 0 then
    return; -- already applied
  end if;
  if (length(_def) - length(replace(_def, _old, ''))) / length(_old) <> 1 then
    raise exception 'file_start is not as 2026120106 left it';
  end if;
  execute replace(_def, _old, _new);
end
$patch$;

commit;
