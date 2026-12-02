-- Undo for 2026120203_split_recording_part.sql. Not applied anywhere.
--
-- PART 0 is the stop that deletes nothing: the rec-part-split route is refused (the edge function answers a server
-- error, and Edit a Part says it did not save; nothing else changes). Parts already split stay, play and go as before.
-- Run PART 0 alone to stop; run the whole file to remove everything.
--
-- The full removal refuses, with nothing changed, while any part made by a split is kept: two parts would share one
-- file, which the old table cannot hold (its path was unique) and whose removal the old trigger would get wrong.
-- (After PART 0 those go only as their students delete them: deleting them is deleting students' work, so Colin's
-- decision.) Then it takes back the five patched functions' edits (each again byte for byte as live had it), drops
-- the function, and puts the table back as it was: the unique path, its check by the part's own id, no file_id. The
-- table keeps one dropped-column slot, which nothing reads. Safe to run twice.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

-- PART 0 begins
do $stop$
begin
    if to_regprocedure('student_submit.rec_part_split(text,uuid,uuid,integer,uuid,text)') is not null then
        revoke all on function student_submit.rec_part_split(text, uuid, uuid, integer, uuid, text) from public, anon, authenticated, service_role;
        if exists (select 1 from pg_roles where rolname = 'fv_student_submit') then
            revoke all on function student_submit.rec_part_split(text, uuid, uuid, integer, uuid, text) from fv_student_submit;
        end if;
    end if;
end
$stop$;
-- PART 0 ends

lock table public.recording_part in access exclusive mode;

do $refuse$
declare
    _n bigint := 0;
begin
    -- Through execute: on a second run, with the column gone, nothing names it.
    if exists (select 1 from pg_attribute where attrelid = 'public.recording_part'::regclass and attname = 'file_id' and not attisdropped) then
        execute 'select count(*) from public.recording_part where file_id is not null' into _n;
    end if;
    if _n > 0 then
        raise exception '% parts made by a split are kept. Nothing was changed.', _n;
    end if;
end
$refuse$;

do $unpatch$
declare
  -- EDITS-BEGIN
  _edits text[][] := array[
    -- function, text to find, replacement
    array['public._recording_part_removed()',
          'begin
    insert into submission_file_removal',
          'begin
    -- 2026120203: a split''s other half still plays this file: it stays. (Halves going in one statement are both
    -- gone by the time this runs, so the file is queued once.)
    if exists (select 1 from recording_part p where p.path = old.path) then
        return null;
    end if;
    insert into submission_file_removal'],
    array['public._work_class_full(uuid,jsonb)',
          '                                u0.bytes + (select coalesce(sum(p.bytes), 0)
                                              from recording_part p where p.course_id = p_course_id and p.status = ''ready'')::bigint as bytes) u,',
          '                                u0.bytes + (select coalesce(sum(f.bytes), 0)
                                              -- 2026120203: a file two parts play (a split) counts once
                                              from (select distinct p.path, p.bytes from recording_part p
                                                     where p.course_id = p_course_id and p.status = ''ready'') f)::bigint as bytes) u,'],
    array['student_submit.rec_part_start(text,uuid,uuid,text,integer,jsonb,text,bigint,uuid,text)',
          'where p.enrollment_id = p_enrollment_id and p.created_at > now() - interval ''1 hour'') > 1073741824 then',
          'where p.enrollment_id = p_enrollment_id and p.file_id is null and p.created_at > now() - interval ''1 hour'') > 1073741824 then'],
    array['student_submit._take_hour_bytes(uuid)',
          'select p.declared_bytes from recording_part p where p.enrollment_id = p_enrollment_id and p.created_at > now() - interval ''1 hour''',
          'select p.declared_bytes from recording_part p where p.enrollment_id = p_enrollment_id and p.file_id is null and p.created_at > now() - interval ''1 hour'''],
    array['student_submit.rec_links(text,uuid,uuid,text)',
          'jsonb_build_object(''id'', p.id, ''path'', p.path, ''mime'', p.mime)',
          'jsonb_build_object(''id'', p.id, ''path'', p.path, ''mime'', p.mime, ''file'', coalesce(p.file_id, p.id))']
  ];
  -- EDITS-END
  _fn   text;
  _def  text;
  _hits int;
  i     int;
begin
  for _fn in select distinct _edits[k][1] from generate_subscripts(_edits, 1) k loop
    _def := pg_get_functiondef(to_regprocedure(_fn));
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

drop function if exists student_submit.rec_part_split(text, uuid, uuid, integer, uuid, text);

do $table$
begin
    alter table public.recording_part drop constraint if exists recording_part_file_not_self;
    alter table public.recording_part drop constraint if exists recording_part_path_shape;
    alter table public.recording_part add constraint recording_part_path_shape
        check (path = course_id::text || '/' || assessment_id::text || '/' || enrollment_id::text || '/' || id::text);
    if not exists (select 1 from pg_constraint where conrelid = 'public.recording_part'::regclass and conname = 'recording_part_path_key') then
        alter table public.recording_part add constraint recording_part_path_key unique (path);
    end if;
    drop index if exists public.recording_part_path;
    alter table public.recording_part drop column if exists file_id;
end
$table$;
commit;
