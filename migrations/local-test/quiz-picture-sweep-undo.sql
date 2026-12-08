-- Undo for migrations/2026120902_quiz_picture_sweep.sql (2026-12-08). Puts photo_lifecycle_nightly back exactly as
-- live had it before the file (md5 18251ff27e181b468803616208e46931; its text below is live's, as
-- migrations/baseline/30-functions.sql printed it) and drops public._quiz_picture_sweep_unsaved. Deletes no row: a
-- picture's file the sweep queued stays queued (its row is gone, so the file must go), and photo_check_log keeps its
-- rows. One transaction; safe to run twice; on a database without the file it changes nothing. It stops with nothing
-- changed if the procedure is neither as the file leaves it nor as it was before.
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $guard$
declare
    _md5 text := coalesce(md5(pg_get_functiondef(to_regprocedure('public.photo_lifecycle_nightly()'))), 'absent');
    _fn  text := coalesce(md5(pg_get_functiondef(to_regprocedure('public._quiz_picture_sweep_unsaved(uuid,timestamp with time zone)'))), 'absent');
begin
    if _md5 not in (
        -- FINGERPRINTS-BEGIN undo
        '651c0e6ddae2e8309d1e069a62a23f24', '18251ff27e181b468803616208e46931'
        -- FINGERPRINTS-END
    ) then
        raise exception 'photo_lifecycle_nightly is neither as 2026120902 leaves it nor as it was before (found %). Nothing was changed.', _md5;
    end if;
    if _fn not in (
        -- FINGERPRINTS-BEGIN undo-new
        '8c1744fa06eb8e8263487a962f4cc346', 'absent'
        -- FINGERPRINTS-END
    ) then
        raise exception '_quiz_picture_sweep_unsaved is not as 2026120902 leaves it (found %). Nothing was changed.', _fn;
    end if;
end
$guard$;

-- photo_lifecycle_nightly as live had it before the file.
CREATE OR REPLACE PROCEDURE public.photo_lifecycle_nightly()
 LANGUAGE plpgsql
AS $procedure$
declare
    _course uuid;
    _failed integer := 0;
    _state  text;
    _msg    text;
    _miss   jsonb;
    _stuck  jsonb;
begin
    delete from public.photo_check_log where at < now() - interval '90 days';
    delete from public.photo_keep_check k where not exists (select 1 from public.course c where c.id = k.course_id);
    commit;
    -- Every class with work, and every class that has a folder in the bucket (section 4).
    for _course in
        select s.course_id from public.submission s
        union
        select c.id from public.course c
         where c.id in (select distinct fv_private.work_path_course(o.name) from storage.objects o
                         where o.bucket_id = public._work_bucket() and o.archived_at is null and not o.is_delete_marker)
        union
        -- and every class with a handout still uploading, or a PDF's original still uploading (2026112408),
        -- so one never finished is dropped
        select r.course_id from public.assessment_resource r where r.status = 'uploading' or r.original_status = 'uploading'
        union
        -- 2026120101: and every class with a recording's part, for the two-hour expiry and the 365-day rule
        select p.course_id from public.recording_part p
        union
        -- 2026120108: and every class with a take, for its 30 days and the 365-day rule
        select t.course_id from public.recording_take t
        order by 1
    loop
        begin
            perform set_config('lock_timeout', '10s', true);
            perform public._photo_keep_class(_course, now());
            perform public._photo_strays(_course, now());
            _miss := public._photo_missing(_course);
            if (_miss->>'n')::int > 0 then
                perform public._photo_log(_course, 'missing_file', (_miss->>'n')::int, _miss->'file_ids');
            end if;
        exception when others then
            get stacked diagnostics _state = returned_sqlstate, _msg = message_text;
            perform public._photo_log(_course, 'error', 1, jsonb_build_object('sqlstate', _state, 'message', _msg));
            _failed := _failed + 1;
        end;
        commit;
    end loop;
    begin
        perform set_config('lock_timeout', '10s', true);
        perform public._photo_strays(null, now());
    exception when others then
        get stacked diagnostics _state = returned_sqlstate, _msg = message_text;
        perform public._photo_log(null, 'error', 1, jsonb_build_object('sqlstate', _state, 'message', _msg));
        _failed := _failed + 1;
    end;
    commit;
    -- Files due for hours: the calls to the edge function are not working (section 6).
    _stuck := public._photo_stuck();
    if (_stuck->>'n')::int > 0 then
        perform public._photo_log(null, 'error', 1, jsonb_build_object('stuck_files', (_stuck->>'n')::int, 'due_since', _stuck->'due_since'));
        _failed := _failed + 1;
    end if;
    commit;
    if _failed > 0 then
        raise exception 'photo_lifecycle_nightly: % part(s) of this run failed or found files stuck in the queue; the rest is done. See public.photo_check_log.', _failed;
    end if;
end;
$procedure$;

drop function if exists public._quiz_picture_sweep_unsaved(uuid, timestamptz);

do $lastcheck$
begin
    if md5(pg_get_functiondef(to_regprocedure('public.photo_lifecycle_nightly()'))) <> '18251ff27e181b468803616208e46931' then
        raise exception 'photo_lifecycle_nightly did not come back as it was. Nothing was changed.';
    end if;
    if to_regprocedure('public._quiz_picture_sweep_unsaved(uuid,timestamp with time zone)') is not null then
        raise exception '_quiz_picture_sweep_unsaved is still there. Nothing was changed.';
    end if;
end
$lastcheck$;

commit;
