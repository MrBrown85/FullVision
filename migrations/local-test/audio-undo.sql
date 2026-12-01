-- Undo for 2026120101_audio.sql, 2026120102_audio_routes.sql and 2026120104_audio_teacher.sql. Not applied anywhere.
--
-- PART 0 is the stop that deletes nothing: no student route and no teacher call for recordings can run (the edge
-- function's calls are refused, so the student page shows its "try again" answer; the teacher's four calls are
-- refused), and nothing else changes. Photos, writing and Word files are untouched. Run PART 0 alone to stop; run
-- the whole file to remove everything.
--
-- The full removal refuses, with nothing changed, while any part, sent recording or link is kept, or any piece has
-- a recording setting that is not its default: those are students' work and teachers' choices, and the parts'
-- storage files would be left with nothing to delete them. Then it takes back the five patched functions' edits (each
-- again byte for byte as live had it), drops what the three files made, the six settings, the bucket (only if it is
-- empty: Supabase removes a bucket's files only through the Storage API) and its policies, and puts write_log's check
-- back (deleting its 'recording' rows first: they are counts kept a day, for the hour's limit). Safe to run twice.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

-- PART 0 begins
do $stop$
declare
    _f text;
begin
    for _f in select unnest(array[
        'student_submit.rec_list(text,uuid,text)', 'student_submit.rec(text,uuid,uuid,text)', 'student_submit.rec_links(text,uuid,uuid,text)',
        'student_submit.rec_feedback(text,uuid,uuid,text)',
        'student_submit.rec_part_start(text,uuid,uuid,text,integer,jsonb,text,bigint,uuid,text)',
        'student_submit.rec_part_where(text,uuid,uuid,text)', 'student_submit.rec_part_finish(text,uuid,uuid,boolean,text,text)',
        'student_submit.rec_part_update(text,uuid,uuid,jsonb,text)', 'student_submit.rec_part_move(text,uuid,uuid,uuid,text)',
        'student_submit.rec_part_delete(text,uuid,uuid,text)', 'student_submit.rec_send(text,uuid,uuid,jsonb,uuid,text)',
        'student_submit.rec_unsend(text,uuid,uuid,text)', 'student_submit.rec_link(text,uuid,uuid,text,uuid,text)',
        'public.list_course_recordings(uuid)', 'public.save_recording_comments(uuid,jsonb,integer,uuid)',
        'public.save_recording_transcript(uuid,jsonb,uuid)', 'public.set_assessment_recording(uuid,jsonb,uuid)']) loop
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
    _m bigint := 0;
begin
    -- Counted through execute: on a second run, with the tables and columns gone, nothing names them.
    if to_regclass('public.recording_part') is not null then
        execute 'select (select count(*) from public.recording_part) + (select count(*) from public.submission_recording)
                      + (select count(*) from public.submission_link)' into _n;
    end if;
    if _n > 0 then
        raise exception 'Recordings are kept (% parts, sent recordings and links). Nothing was changed.', _n;
    end if;
    if exists (select 1 from pg_attribute where attrelid = 'public.assessment'::regclass and attname = 'takes_recording' and not attisdropped) then
        execute 'select count(*) from public.assessment where takes_recording or takes_link or recording_minutes is not null
                    or recording_minutes_per <> ''all''' || case when to_regclass('public.assessment_team') is null
                    then ' or self_groups <> ''no'' or self_group_max is not null' else '' end into _m;
    end if;
    if _m > 0 then
        raise exception '% pieces have a recording setting turned on. Nothing was changed.', _m;
    end if;
end
$refuse$;

do $unpatch$
declare
  -- EDITS-BEGIN
  _edits text[][] := array[
    -- function, text to find, replacement
    array['public._work_drop_expired(uuid)',
          '     where course_id = p_course_id and status = ''uploading'' and started_at < now() - _work_hold();
',
          '     where course_id = p_course_id and status = ''uploading'' and started_at < now() - _work_hold();
    -- 2026120101: a recording''s part not finished in two hours goes too (its trigger queues the file), and is
    -- counted with the sends that went, so the nightly log says so.
    with gone as (delete from recording_part
                   where course_id = p_course_id and status = ''uploading'' and created_at < now() - _work_hold()
               returning 1)
    select _n + count(*) into _n from gone;
'],
    array['public._photo_keep_class(uuid,timestamp with time zone)',
          '         where s.id = o.submission_id and s.course_id = p_course_id and s.state = ''sent'' and o.started_at < _cutoff;
',
          '         where s.id = o.submission_id and s.course_id = p_course_id and s.state = ''sent'' and o.started_at < _cutoff;
        -- 2026120101: recordings'' parts go with the pages, by the same rule, sent or not, and are logged, so a
        -- class whose only work is audio never loses it unsaid.
        with gone as (delete from recording_part p where p.course_id = p_course_id and p.created_at < _cutoff returning 1)
        select count(*) into _parts from gone;
        if _parts > 0 then
            perform _photo_log(p_course_id, ''keep_photos_until'', _parts,
                               jsonb_build_object(''before'', _cutoff, ''recording_parts'', _parts, ''rule'', ''not_opened_a_year'', ''last_opened'', _opened));
        end if;
'],
    array['public._photo_keep_class(uuid,timestamp with time zone)',
          '    _pages   int := 0;
',
          '    _pages   int := 0;
    _parts   int := 0;   -- 2026120101: recordings'' parts the 365-day rule took
'],
    array['public._work_class_full(uuid,jsonb)',
          '             where s.course_id = p_course_id) u,
',
          '             where s.course_id = p_course_id) u0
     -- 2026120101: a class''s recordings count with its photos once they are stored (a part still uploading
     -- counts only against its student''s own limits, so no one student''s uploads can fill the class)
     cross join lateral (select u0.pages,
                                u0.bytes + (select coalesce(sum(p.bytes), 0)
                                              from recording_part p where p.course_id = p_course_id and p.status = ''ready'')::bigint as bytes) u,
'],
    array['public._assessment_work_json(uuid)',
          '                              ''students_see_markup'', a.students_see_markup)
',
          '                              ''students_see_markup'', a.students_see_markup,
                              -- 2026120101: the six recording settings, read by the teacher''s app with the others
                              ''takes_recording'', a.takes_recording, ''recording_minutes'', a.recording_minutes,
                              ''recording_minutes_per'', a.recording_minutes_per, ''takes_link'', a.takes_link,
                              ''self_groups'', a.self_groups, ''self_group_max'', a.self_group_max)
'],
    array['public.photo_lifecycle_nightly()',
          '        select r.course_id from public.assessment_resource r where r.status = ''uploading'' or r.original_status = ''uploading''
',
          '        select r.course_id from public.assessment_resource r where r.status = ''uploading'' or r.original_status = ''uploading''
        union
        -- 2026120101: and every class with a recording''s part, for the two-hour expiry and the 365-day rule
        select p.course_id from public.recording_part p
']
  ];
  -- EDITS-END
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

drop function if exists public.list_course_recordings(uuid);
drop function if exists public.save_recording_comments(uuid, jsonb, integer, uuid);
drop function if exists public.save_recording_transcript(uuid, jsonb, uuid);
drop function if exists public.set_assessment_recording(uuid, jsonb, uuid);
drop function if exists public._rec_comment_list(jsonb);
drop function if exists student_submit.rec_list(text, uuid, text);
drop function if exists student_submit.rec(text, uuid, uuid, text);
drop function if exists student_submit.rec_links(text, uuid, uuid, text);
drop function if exists student_submit.rec_feedback(text, uuid, uuid, text);
drop function if exists student_submit.rec_part_start(text, uuid, uuid, text, integer, jsonb, text, bigint, uuid, text);
drop function if exists student_submit.rec_part_where(text, uuid, uuid, text);
drop function if exists student_submit.rec_part_finish(text, uuid, uuid, boolean, text, text);
drop function if exists student_submit.rec_part_update(text, uuid, uuid, jsonb, text);
drop function if exists student_submit.rec_part_move(text, uuid, uuid, uuid, text);
drop function if exists student_submit.rec_part_delete(text, uuid, uuid, text);
drop function if exists student_submit.rec_send(text, uuid, uuid, jsonb, uuid, text);
drop function if exists student_submit.rec_unsend(text, uuid, uuid, text);
drop function if exists student_submit.rec_link(text, uuid, uuid, text, uuid, text);
drop function if exists student_submit._rec_attach_target(jsonb, uuid, uuid, uuid);
drop function if exists student_submit._rec_revision_target(jsonb, uuid, uuid);
drop function if exists student_submit._rec_locked(uuid, uuid[]);
drop function if exists student_submit._rec_revision(uuid, uuid);
drop function if exists student_submit._rec_state(uuid, uuid, uuid[], jsonb);
drop function if exists student_submit._rec_parts_json(uuid, uuid[]);
do $partjson$
begin
    -- Its argument is the table's row type: named through execute, so a second run (table gone) plans.
    if to_regclass('public.recording_part') is not null then
        execute 'drop function if exists student_submit._rec_part_json(public.recording_part)';
    end if;
end
$partjson$;
drop function if exists student_submit._rec_name(text);
drop function if exists student_submit._rec_returned(uuid, uuid);
drop function if exists student_submit._rec_grading(uuid, uuid[], uuid);
drop function if exists student_submit._rec_sent(uuid, uuid[]);
drop function if exists student_submit._rec_ctx(text, uuid, uuid, boolean);
drop function if exists student_submit._rec_members(uuid, uuid);
drop policy if exists fv_student_audio_read on storage.objects;
drop policy if exists fv_student_audio_fence on storage.objects;
drop policy if exists fv_student_audio_teachers_only on storage.objects;
drop function if exists fv_private.audio_read_allowed(text);
drop table if exists public.recording_transcript;
drop table if exists public.recording_comments;
drop table if exists public.submission_link;
drop table if exists public.submission_recording;
drop table if exists public.recording_part;
drop function if exists public._recording_part_removed();
drop function if exists public._submission_recording_removed();
drop function if exists public._rec_keep_ok(jsonb, integer);
drop function if exists public._rec_peaks_ok(jsonb);
drop function if exists public._rec_transcript_ok(jsonb);
drop function if exists public._rec_kept_ms(jsonb);
alter table public.assessment
    drop column if exists takes_recording, drop column if exists recording_minutes, drop column if exists recording_minutes_per,
    drop column if exists takes_link;
do $selfgroups$
begin
    -- self_groups and self_group_max are the teams file's too (2026120103): they stay while its tables are there.
    if to_regclass('public.assessment_team') is null then
        alter table public.assessment drop column if exists self_groups, drop column if exists self_group_max;
    end if;
end
$selfgroups$;
delete from student_submit.write_log where kind = 'recording';
do $kind$
begin
    if exists (select 1 from pg_constraint where conrelid = 'student_submit.write_log'::regclass
                and conname = 'write_log_kind_check' and pg_get_constraintdef(oid) like '%''recording''%') then
        alter table student_submit.write_log
            drop constraint write_log_kind_check,
            add constraint write_log_kind_check
                check (kind = any (array['reflect'::text, 'seen'::text, 'finish'::text, 'answer'::text, 'bulletin'::text, 'quiz'::text, 'writing'::text]));
    end if;
end
$kind$;
delete from storage.buckets b
 where b.id = 'student-audio' and not exists (select 1 from storage.objects o where o.bucket_id = 'student-audio');
commit;
