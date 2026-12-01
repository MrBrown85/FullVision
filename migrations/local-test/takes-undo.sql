-- Undo for 2026120107_recording_takes.sql. Not applied anywhere.
--
-- PART 0 is the stop that deletes nothing: the five rec-take routes are refused (the edge function answers a server
-- error, which the device's safety copy only queues behind: a recording never stops for it), and nothing else
-- changes. Takes already saved stay, and still go by their 30 days and every other path. Run PART 0 alone to stop;
-- run the whole file to remove everything.
--
-- The full removal refuses, with nothing changed, while any take is kept: those are students' recordings in
-- progress, and their pieces would be left with nothing to delete them. (After PART 0 they all go within 30 days, or
-- at once by deleting the rows, which queues their pieces: a deletion of students' data, so Colin's decision.) Then it
-- takes back the three patched functions' edits (each again byte for byte as live had it), drops what the file made,
-- and the bucket only if it is empty (Supabase removes a bucket's files only through the Storage API). Safe to run
-- twice.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

-- PART 0 begins
do $stop$
declare
    _f text;
begin
    for _f in select unnest(array[
        'student_submit.rec_take_start(text,uuid,uuid,text,uuid,uuid,text,text)',
        'student_submit.rec_take_links(text,uuid,uuid,integer,integer,jsonb,text,text)',
        'student_submit.rec_take_list(text,uuid,uuid,text,text)', 'student_submit.rec_take_read(text,uuid,uuid,integer,text,text)',
        'student_submit.rec_take_drop(text,uuid,uuid,text)']) loop
        if to_regprocedure(_f) is not null then
            execute format('revoke all on function %s from public, anon, authenticated, service_role', to_regprocedure(_f));
            if exists (select 1 from pg_roles where rolname = 'fv_student_submit') then
                execute format('revoke all on function %s from fv_student_submit', to_regprocedure(_f));
            end if;
        end if;
    end loop;
end
$stop$;
-- PART 0 ends

do $refuse$
declare
    _n bigint := 0;
begin
    -- Counted through execute: on a second run, with the table gone, nothing names it.
    if to_regclass('public.recording_take') is not null then
        execute 'select count(*) from public.recording_take' into _n;
    end if;
    if _n > 0 then
        raise exception '% takes are kept. Nothing was changed.', _n;
    end if;
end
$refuse$;

do $unpatch$
declare
  -- EDITS-BEGIN
  _edits text[][] := array[
    -- function, text to find, replacement
    array['public._work_drop_expired(uuid)',
          '    select _n + count(*) into _n from gone;
',
          '    select _n + count(*) into _n from gone;
    -- 2026120107: and a take (a recording''s safety copy) with nothing for 30 days (its trigger queues the pieces).
    _n := _n + _take_expire(p_course_id);
'],
    array['public._photo_keep_class(uuid,timestamp with time zone)',
          '        select count(*) into _parts from gone;
',
          '        select count(*) into _parts from gone;
        -- 2026120107: and every take''s safety copy, by the same rule, counted with the parts.
        with gone as (delete from recording_take t where t.course_id = p_course_id and t.started_at < _cutoff returning 1)
        select _parts + count(*) into _parts from gone;
'],
    array['public.photo_lifecycle_nightly()',
          '        select p.course_id from public.recording_part p
',
          '        select p.course_id from public.recording_part p
        union
        -- 2026120107: and every class with a take, for its 30 days and the 365-day rule
        select t.course_id from public.recording_take t
']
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

drop trigger if exists recording_take_left on public.enrollment;
drop trigger if exists recording_take_left on public.course;
drop function if exists student_submit.rec_take_start(text, uuid, uuid, text, uuid, uuid, text, text);
drop function if exists student_submit.rec_take_links(text, uuid, uuid, integer, integer, jsonb, text, text);
drop function if exists student_submit.rec_take_list(text, uuid, uuid, text, text);
drop function if exists student_submit.rec_take_read(text, uuid, uuid, integer, text, text);
drop function if exists student_submit.rec_take_drop(text, uuid, uuid, text);
drop function if exists student_submit._take_hour_bytes(uuid);
drop function if exists public._take_expire(uuid);
do $rowtype$
begin
    -- Their arguments are the table's row type: named through execute, so a second run (table gone) plans.
    if to_regclass('public.recording_take') is not null then
        execute 'drop function if exists student_submit._take_json(public.recording_take,text)';
        execute 'drop function if exists student_submit._take_paths(public.recording_take, integer, integer)';
        execute 'drop function if exists public._take_last_at(public.recording_take)';
        execute 'drop function if exists public._take_landed(public.recording_take)';
        execute 'drop function if exists public._take_prefix(public.recording_take)';
    end if;
end
$rowtype$;
drop table if exists public.recording_take;
drop function if exists public._recording_take_removed();
drop function if exists public._recording_take_left();
drop policy if exists fv_student_takes_closed on storage.objects;
delete from storage.buckets b
 where b.id = 'student-takes' and not exists (select 1 from storage.objects o where o.bucket_id = 'student-takes');
commit;
