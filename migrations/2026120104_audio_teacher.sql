-- 2026120104_audio_teacher.sql: recordings, part 3 of 3: the teacher's four recording calls.
-- NOT APPLIED. Apply only on Colin's OK, straight after 2026120102_audio_routes.sql.
--
-- == What it adds ==
-- For the class's teacher (authenticated; fv_owns_* decides; each write idempotent through p_idempotency_key, as
-- fv_idem_check and fv_idem_store keep every write RPC):
--   public.list_course_recordings(course)                                  every recording and link sent in a class,
--                                                                          and each piece's recording settings
--   public.save_recording_comments(submission, comments, base_rev, key)    the comments at a moment, replaced whole
--   public.save_recording_transcript(submission, transcript, key)          a teacher-made transcript (null deletes it)
--   public.set_assessment_recording(assessment, patch, key)                the piece's six recording settings
-- And the rule a comment list keeps, public._rec_comment_list, which no role may call.
--
-- == What it changes that exists ==
-- Nothing. It only adds functions. set_assessment_recording writes the six settings 2026120101 added, and turns a
-- piece's Student Work from No to Photos or PDFs when a recording or a link is turned on for it (the plan, call 2).
--
-- == What it does to existing rows ==
-- Nothing.
--
-- == What it depends on ==
-- 2026120101 and 2026120102; the functions it calls, each as live has them (the guard checks their md5s). Not
-- collation, locale, time zone, search path or the applying role (as 2026120101 says). No backslash and no
-- non-ASCII character in the file.
--
-- == How to apply ==
-- See 2026120101's header: this file is its step 4, as one migration named audio_teacher. One transaction; it
-- takes no table lock.
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $guard$
declare
    _f   record;
    _md5 text;
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    if to_regclass('public.recording_comments') is null or to_regprocedure('student_submit.rec_send(text,uuid,uuid,jsonb,uuid,text)') is null then
        raise exception '2026120101_audio.sql and 2026120102_audio_routes.sql first. Nothing was changed.';
    end if;
    -- What the new code calls, as live has it (or as 2026120101 leaves it).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relied
            ('public.fv_owns_course(uuid)', 'e3afeca06043a6e907e6f4ae777c85da'),
            ('public.fv_owns_assessment(uuid)', '9f4c680c35f9f3ac32e8290824707673'),
            ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
            ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
            ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
            ('public._rec_transcript_ok(jsonb)', '93e2f65771ffb15a61db1b9d27cd106a')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- New: absent, or as this file leaves them.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN new
            ('public._rec_comment_list(jsonb)', 'adc529724bd9efc06abd45cef7da891b'),
            ('public.list_course_recordings(uuid)', 'b2bbd547823379abf464a015060164f9'),
            ('public.save_recording_comments(uuid,jsonb,integer,uuid)', 'df44b23fc359d38aa49435115978a1eb'),
            ('public.save_recording_transcript(uuid,jsonb,uuid)', '3ad8304f4cbc044ee1883a83fe6e2ebe'),
            ('public.set_assessment_recording(uuid,jsonb,uuid)', 'b23a740d333e918996ea493ce46080e8')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> 'absent' and _md5 <> _f.becomes then
            raise exception '% already exists and is not as this file leaves it (found %). Nothing was changed.', _f.fn, _md5;
        end if;
    end loop;
    if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public' and p.proname in ('_rec_comment_list', 'list_course_recordings', 'save_recording_comments',
                                                              'save_recording_transcript', 'set_assessment_recording')
                  and p.oid not in (select coalesce(to_regprocedure(s)::oid, 0) from unnest(array[
                      'public._rec_comment_list(jsonb)', 'public.list_course_recordings(uuid)',
                      'public.save_recording_comments(uuid,jsonb,integer,uuid)', 'public.save_recording_transcript(uuid,jsonb,uuid)',
                      'public.set_assessment_recording(uuid,jsonb,uuid)']) s)) then
        raise exception 'a function with one of this file''s names and other arguments is there. Nothing was changed.';
    end if;
end
$guard$;

-- == 1. The rule a comment list keeps ==
create or replace function public._rec_comment_list(p_comments jsonb)
 returns jsonb
 language plpgsql
 immutable
 set search_path to 'pg_catalog', 'pg_temp'
as $function$
-- The teacher's comments at a moment (2026120102): at most 300, each {id, at, crit, text}: an id of 1 to 40
-- characters (none twice), a whole millisecond of the recording (0 to 180 hours), a criterion's id or null, and 1
-- to 2,000 characters of text (a mark, whose id starts mk-, may have none). Answers the list with only those keys;
-- anything else is 22023.
declare
    _c   jsonb;
    _out jsonb := '[]'::jsonb;
    _ids text[] := '{}';
begin
    if p_comments is null or jsonb_typeof(p_comments) <> 'array' or jsonb_array_length(p_comments) > 300 then
        raise exception 'comments are a list of at most 300' using errcode = '22023';
    end if;
    for _c in select x from jsonb_array_elements(p_comments) x loop
        if jsonb_typeof(_c) <> 'object'
           or exists (select 1 from jsonb_object_keys(_c) k where k not in ('id', 'at', 'crit', 'text'))
           or jsonb_typeof(_c->'id') is distinct from 'string' or char_length(_c->>'id') not between 1 and 40
           or (_c->>'id') = any (_ids)
           or jsonb_typeof(_c->'at') is distinct from 'number' or (_c->>'at') collate "C" !~ '^[0-9]{1,9}$'
           or (_c->>'at')::bigint > 648000000
           or (jsonb_typeof(_c->'crit') is not null and jsonb_typeof(_c->'crit') <> 'null'
               and (jsonb_typeof(_c->'crit') <> 'string'
                    or (_c->>'crit') collate "C" !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'))
           or jsonb_typeof(_c->'text') is distinct from 'string'
           -- a mark (a level clicked at a moment; its id starts mk-) may have no words
           or (char_length(btrim(_c->>'text')) = 0 and left(_c->>'id', 3) <> 'mk-')
           or char_length(_c->>'text') > 2000 then
            raise exception 'a comment is {id, at, crit, text}' using errcode = '22023';
        end if;
        _ids := _ids || (_c->>'id');
        _out := _out || jsonb_build_array(jsonb_build_object('id', _c->'id', 'at', (_c->>'at')::bigint,
                                                             'crit', case when jsonb_typeof(_c->'crit') = 'string' then _c->'crit' end,
                                                             'text', _c->'text'));
    end loop;
    return _out;
end;
$function$;

-- == 2. The teacher's four calls ==
create or replace function public.list_course_recordings(p_course_id uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
-- Every recording and link sent in the class, for its teacher (2026120102): the parts as they were sent, each
-- with its file's name (read through the bucket's policy) and whether the file is still kept; the students' and
-- the teacher's transcripts; the comments at a moment; and each piece's recording settings.
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_course(p_course_id) then
        raise exception 'course not found' using errcode = 'P0002';
    end if;
    return jsonb_build_object(
        'bucket', 'student-audio',
        'settings', coalesce((
            select jsonb_agg(jsonb_build_object('assessment_id', a.id, 'takes_recording', a.takes_recording,
                                                'recording_minutes', a.recording_minutes, 'recording_minutes_per', a.recording_minutes_per,
                                                'takes_link', a.takes_link, 'self_groups', a.self_groups, 'self_group_max', a.self_group_max)
                             order by a.id)
              from assessment a
             where a.course_id = p_course_id
               and (a.takes_recording or a.takes_link or a.recording_minutes is not null or a.self_groups <> 'no'
                    or a.self_group_max is not null or a.recording_minutes_per <> 'all')), '[]'::jsonb),
        'recordings', coalesce((
            select jsonb_agg(jsonb_build_object(
                       'submission_id', s.id, 'assessment_id', s.assessment_id, 'enrollment_id', s.enrollment_id,
                       'sent_by', r.sent_by, 'sent_at', r.sent_at, 'is_late', r.is_late, 'ms', r.ms, 'version', s.version,
                       -- Sent Again: the first sending's snapshot, from the revision request that asked for this one
                       'first', case when s.version > 1 then (
                           select jsonb_build_object('submission_id', fr.submission_id, 'sent_at', fr.sent_at, 'ms', fr.ms,
                                                     'parts', (select jsonb_agg(x || jsonb_build_object('path', p.path, 'kept', p.id is not null)
                                                                                order by n)
                                                                 from jsonb_array_elements(fr.parts) with ordinality as t(x, n)
                                                                 left join recording_part p on p.id = (x->>'id')::uuid and p.status = 'ready'))
                             from revision_request q join submission_recording fr on fr.submission_id = q.first_submission_id
                            where q.assessment_id = s.assessment_id and q.enrollment_id = s.enrollment_id and q.state <> 'cancelled'
                            order by q.created_at desc, q.id limit 1) end,
                       'parts', (select jsonb_agg(x || jsonb_build_object('path', p.path, 'peaks', coalesce(p.peaks, '[]'::jsonb),
                                                                          'at', p.created_at, 'kept', p.id is not null)
                                                  order by n)
                                   from jsonb_array_elements(r.parts) with ordinality as t(x, n)
                                   left join recording_part p on p.id = (x->>'id')::uuid and p.status = 'ready'),
                       'transcript', case when r.transcript is not null then r.transcript || jsonb_build_object('by', 'students') end,
                       'teacher_transcript', (select t.transcript || jsonb_build_object('by', 'teacher', 'updated_at', t.updated_at)
                                                from recording_transcript t where t.submission_id = s.id),
                       'comments', coalesce((select c.comments from recording_comments c where c.submission_id = s.id), '[]'::jsonb),
                       'comments_rev', coalesce((select c.rev from recording_comments c where c.submission_id = s.id), 0))
                     order by r.sent_at, s.id)
              from submission s join submission_recording r on r.submission_id = s.id
             where s.course_id = p_course_id and s.state = 'sent'), '[]'::jsonb),
        'links', coalesce((
            select jsonb_agg(jsonb_build_object('submission_id', s.id, 'assessment_id', s.assessment_id, 'enrollment_id', s.enrollment_id,
                                                'sent_by', l.sent_by, 'url', l.url, 'at', l.added_at)
                             order by l.added_at, s.id)
              from submission s join submission_link l on l.submission_id = s.id
             where s.course_id = p_course_id and s.state = 'sent'), '[]'::jsonb));
end;
$function$;

create or replace function public.save_recording_comments(p_submission_id uuid, p_comments jsonb, p_base_rev integer default null,
                                                          p_idempotency_key uuid default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
-- The teacher's comments at a moment on a sent recording, the whole list replaced (as save_writing_comments): a
-- stale p_base_rev is "changed" with nothing saved; a used key replays. A comment counts as grading started.
declare
    _cached jsonb;
    _course uuid;
    _list   jsonb;
    _c      recording_comments%rowtype;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if p_base_rev is not null and p_base_rev < 0 then
        raise exception 'base_rev must be 0 or more' using errcode = '22023';
    end if;
    _list := _rec_comment_list(p_comments);
    select s.course_id into _course from submission s where s.id = p_submission_id and fv_owns_course(s.course_id);
    if _course is not null then
        perform _grade_return_lock_first(_course);
    end if;
    _cached := fv_idem_check(p_idempotency_key, 'save_recording_comments');
    if _cached is not null then return _cached; end if;
    -- Read again under the lock: it may have been taken back while this call waited.
    if not exists (select 1 from submission s join submission_recording r on r.submission_id = s.id
                    where s.id = p_submission_id and s.course_id = _course and s.state = 'sent') then
        raise exception 'recording not found' using errcode = 'P0002';
    end if;
    select * into _c from recording_comments where submission_id = p_submission_id for update;
    if p_base_rev is not null and coalesce(_c.rev, 0) <> p_base_rev then
        return jsonb_build_object('result', 'changed', 'submission_id', p_submission_id, 'rev', coalesce(_c.rev, 0),
                                  'comments', coalesce(_c.comments, '[]'::jsonb));
    end if;
    insert into recording_comments (submission_id, comments, rev, updated_at)
    values (p_submission_id, _list, 1, clock_timestamp())
    on conflict (submission_id) do update
       set comments = excluded.comments, rev = recording_comments.rev + 1, updated_at = excluded.updated_at
    returning * into _c;
    _cached := jsonb_build_object('result', 'saved', 'submission_id', p_submission_id, 'rev', _c.rev);
    perform fv_idem_store(p_idempotency_key, 'save_recording_comments', _cached);
    return _cached;
end;
$function$;

create or replace function public.save_recording_transcript(p_submission_id uuid, p_transcript jsonb, p_idempotency_key uuid default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
-- A transcript the teacher made on their own computer, kept with the sent recording for the teacher only. Null
-- deletes it. A used key replays.
declare
    _cached jsonb;
    _course uuid;
    _t      jsonb := case when p_transcript is null or jsonb_typeof(p_transcript) = 'null' then null
                          else p_transcript - 'by' - 'updated_at' end;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if _t is not null and not _rec_transcript_ok(_t) then
        raise exception 'a transcript is {lang, lines: [{at, part, text}]}' using errcode = '22023';
    end if;
    select s.course_id into _course from submission s where s.id = p_submission_id and fv_owns_course(s.course_id);
    if _course is not null then
        perform _grade_return_lock_first(_course);
    end if;
    _cached := fv_idem_check(p_idempotency_key, 'save_recording_transcript');
    if _cached is not null then return _cached; end if;
    if not exists (select 1 from submission s join submission_recording r on r.submission_id = s.id
                    where s.id = p_submission_id and s.course_id = _course and s.state = 'sent') then
        raise exception 'recording not found' using errcode = 'P0002';
    end if;
    if _t is null then
        delete from recording_transcript where submission_id = p_submission_id;
    else
        insert into recording_transcript (submission_id, transcript, updated_at) values (p_submission_id, _t, clock_timestamp())
        on conflict (submission_id) do update set transcript = excluded.transcript, updated_at = excluded.updated_at;
    end if;
    _cached := jsonb_build_object('result', case when _t is null then 'deleted' else 'saved' end, 'submission_id', p_submission_id);
    perform fv_idem_store(p_idempotency_key, 'save_recording_transcript', _cached);
    return _cached;
end;
$function$;

create or replace function public.set_assessment_recording(p_assessment_id uuid, p_patch jsonb, p_idempotency_key uuid default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
-- A piece's six recording settings, changed by the keys the patch names. Turning on a recording or a link for a
-- piece that takes no work also turns its Student Work to Photos or PDFs (plan, call 2): a recording rides on
-- the piece's Student Work rules. Answers the settings as they are. A used key replays.
declare
    _cached jsonb;
    _k      text;
    _a      assessment%rowtype;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_assessment(p_assessment_id) then
        raise exception 'assessment not found' using errcode = 'P0002';
    end if;
    _cached := fv_idem_check(p_idempotency_key, 'set_assessment_recording');
    if _cached is not null then return _cached; end if;
    if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
        raise exception 'the patch must be an object' using errcode = '22023';
    end if;
    for _k in select jsonb_object_keys(p_patch) loop
        if _k not in ('takes_recording', 'recording_minutes', 'recording_minutes_per', 'takes_link', 'self_groups', 'self_group_max') then
            raise exception 'unknown setting %', _k using errcode = '22023';
        end if;
    end loop;
    if (p_patch ? 'takes_recording' and jsonb_typeof(p_patch->'takes_recording') <> 'boolean')
       or (p_patch ? 'takes_link' and jsonb_typeof(p_patch->'takes_link') <> 'boolean')
       or (p_patch ? 'recording_minutes' and jsonb_typeof(p_patch->'recording_minutes') <> 'null'
           and (jsonb_typeof(p_patch->'recording_minutes') <> 'number' or (p_patch->>'recording_minutes') collate "C" !~ '^[0-9]{1,3}$'
                or (p_patch->>'recording_minutes')::int not between 1 and 600))
       or (p_patch ? 'recording_minutes_per' and coalesce(p_patch->>'recording_minutes_per', '') not in ('all', 'each'))
       or (p_patch ? 'self_groups' and coalesce(p_patch->>'self_groups', '') not in ('no', 'yes', 'ok'))
       or (p_patch ? 'self_group_max' and jsonb_typeof(p_patch->'self_group_max') <> 'null'
           and (jsonb_typeof(p_patch->'self_group_max') <> 'number' or (p_patch->>'self_group_max') collate "C" !~ '^[0-9]{1,2}$'
                or (p_patch->>'self_group_max')::int not between 2 and 99)) then
        raise exception 'takes_recording and takes_link are true or false; recording_minutes 1 to 600 or null; recording_minutes_per all or each; self_groups no, yes or ok; self_group_max 2 to 99 or null'
            using errcode = '22023';
    end if;
    select * into _a from assessment where id = p_assessment_id for update;
    update assessment
       set takes_recording = case when p_patch ? 'takes_recording' then (p_patch->>'takes_recording')::boolean else takes_recording end,
           recording_minutes = case when p_patch ? 'recording_minutes' then (p_patch->>'recording_minutes')::int else recording_minutes end,
           recording_minutes_per = case when p_patch ? 'recording_minutes_per' then p_patch->>'recording_minutes_per' else recording_minutes_per end,
           takes_link = case when p_patch ? 'takes_link' then (p_patch->>'takes_link')::boolean else takes_link end,
           self_groups = case when p_patch ? 'self_groups' then p_patch->>'self_groups' else self_groups end,
           self_group_max = case when p_patch ? 'self_group_max' then (p_patch->>'self_group_max')::int else self_group_max end,
           updated_at = now()
     where id = p_assessment_id
    returning * into _a;
    if (_a.takes_recording or _a.takes_link) and _a.students_send = 'nothing' then
        update assessment set students_send = 'photos_files' where id = p_assessment_id returning * into _a;
    end if;
    _cached := jsonb_build_object('id', _a.id, 'students_send', _a.students_send, 'takes_recording', _a.takes_recording,
                                  'recording_minutes', _a.recording_minutes, 'recording_minutes_per', _a.recording_minutes_per,
                                  'takes_link', _a.takes_link, 'self_groups', _a.self_groups, 'self_group_max', _a.self_group_max);
    perform fv_idem_store(p_idempotency_key, 'set_assessment_recording', _cached);
    return _cached;
end;
$function$;

-- == 3. Who may call what ==
revoke all on function public._rec_comment_list(jsonb) from public, anon, authenticated, service_role;
revoke all on function public.list_course_recordings(uuid), public.save_recording_comments(uuid, jsonb, integer, uuid),
    public.save_recording_transcript(uuid, jsonb, uuid), public.set_assessment_recording(uuid, jsonb, uuid)
    from public, anon, authenticated, service_role;
grant execute on function public.list_course_recordings(uuid), public.save_recording_comments(uuid, jsonb, integer, uuid),
    public.save_recording_transcript(uuid, jsonb, uuid), public.set_assessment_recording(uuid, jsonb, uuid)
    to authenticated, service_role;

-- == 4. Everything came out as written ==
do $lastcheck$
declare
    _f record;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN check
            ('public._rec_comment_list(jsonb)', 'adc529724bd9efc06abd45cef7da891b'),
            ('public.list_course_recordings(uuid)', 'b2bbd547823379abf464a015060164f9'),
            ('public.save_recording_comments(uuid,jsonb,integer,uuid)', 'df44b23fc359d38aa49435115978a1eb'),
            ('public.save_recording_transcript(uuid,jsonb,uuid)', '3ad8304f4cbc044ee1883a83fe6e2ebe'),
            ('public.set_assessment_recording(uuid,jsonb,uuid)', 'b23a740d333e918996ea493ce46080e8')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        if coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent') <> _f.becomes then
            raise exception '% did not come out as written. Nothing was changed.', _f.fn;
        end if;
        if has_function_privilege('anon', to_regprocedure(_f.fn), 'execute') then
            raise exception '% can be called by a visitor. Nothing was changed.', _f.fn;
        end if;
    end loop;
    if has_function_privilege('authenticated', to_regprocedure('public._rec_comment_list(jsonb)'), 'execute')
       or has_function_privilege('service_role', to_regprocedure('public._rec_comment_list(jsonb)'), 'execute')
       or not has_function_privilege('authenticated', to_regprocedure('public.list_course_recordings(uuid)'), 'execute')
       or not has_function_privilege('authenticated', to_regprocedure('public.set_assessment_recording(uuid,jsonb,uuid)'), 'execute') then
        raise exception 'the grants did not come out as written. Nothing was changed.';
    end if;
end
$lastcheck$;

commit;
