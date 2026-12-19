-- Undo of ../2026121901_keep_office_files.sql: the bucket, the name check and file_start back as 2026120106 left
-- them. It stops, with nothing changed, while any kept file's name ends with one of the six new kinds: the old check
-- would refuse that row. Safe to run twice.
begin;
set local lock_timeout = '5s';
do $guard$
begin
    if exists (select 1 from public.submission_original
                where split_part(path, '.', 2) in ('pptx', 'ppt', 'xlsx', 'xls', 'key', 'numbers')) then
        raise exception 'keep_office_files undo: a PowerPoint, Excel, Keynote or Numbers file is kept; nothing changed';
    end if;
end
$guard$;

update storage.buckets
   set allowed_mime_types = array['application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                                  'application/msword', 'application/vnd.apple.pages']
 where id = 'work-originals';

alter table public.submission_original drop constraint if exists submission_original_path_shape;
alter table public.submission_original add constraint submission_original_path_shape
  check (path in (course_id::text || '/' || submission_id::text || '.docx',
                  course_id::text || '/' || submission_id::text || '.doc',
                  course_id::text || '/' || submission_id::text || '.pages'));

do $patch$
declare
  _fn regprocedure := 'student_submit.file_start(text,uuid,uuid,text,text,bigint,text,text,uuid,text)';
  _new text := '    -- 2026121901: PowerPoint, Excel, Keynote and Numbers too.
    if p_kind is null or p_kind not in (''doc'', ''pages'', ''pptx'', ''ppt'', ''xlsx'', ''xls'', ''key'', ''numbers'') then
        raise exception ''kind must be doc, pages, pptx, ppt, xlsx, xls, key or numbers'' using errcode = ''22023'';';
  _old text := '    if p_kind is null or p_kind not in (''doc'', ''pages'') then
        raise exception ''kind must be doc or pages'' using errcode = ''22023'';';
  _def text := pg_get_functiondef(_fn);
begin
  if position(_new in _def) = 0 then
    return; -- not applied, or already undone
  end if;
  execute replace(_def, _new, _old);
end
$patch$;
commit;
