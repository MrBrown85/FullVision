-- 2026120106_keep_pages_doc.sql: a Pages file or an older Word file (.doc) kept for the teacher, sent alone.
-- NOT APPLIED. Waits for Colin's OK.
--
-- == Why ==
-- Colin, Dec 1 2026 (the board's note beside artboard 65): "Pages and .doc files are kept for you as downloads
-- too, so a student can Send Just the File; you can't comment on those in FullVision."
-- docs/plans/word-files-plan.md, "Keep .pages and .doc". A .pages or .doc file can't become writing in the
-- browser. Its card now offers Paste It Here first and Send Just the File second: the file itself is handed in,
-- with no pages and no writing, and kept whole for the class's teacher to download, beside the Word files
-- 2026113001 keeps.
--
-- == What it adds ==
--   1. The bucket work-originals also takes the Pages type (application/vnd.apple.pages) and the older Word type
--      (application/msword). Still private, still 20 MB, still closed to every role by fv_work_originals_closed.
--   2. A kept file's kind is the ending of its stored name, <class>/<submission>.<kind>: docx (every row there
--      now, and every Word file 2026113001's functions keep), doc or pages. The table's shape check takes the
--      three endings. No new column: the kind is read as split_part(path, '.', 2) (a class's and a submission's
--      ids hold no full stop).
--   3. For the edge function only (service_role, and the login fv_student_submit where it exists):
--        student_submit.file_start(session, enrollment, assessment, intent, kind, bytes, note, followed_plan,
--                                  request_id, ip)
--            a send of a kept file alone, new or replace, started through _send_begin (every rule a send of
--            photos keeps: Send Work on, the piece open and taking work, Replace's rules, twenty sends an hour,
--            the same request id replays), with no pages. Answers the one name to upload the file to.
--            Room is asked first (_kept_room), after the class's expired sends are dropped: one kept file uploading
--            at a time for a student, 200 MB of kept files a student, 2 GB a class; a file still uploading counts at
--            the size its start declared, one abandoned past the two-hour hold not at all.
--        student_submit.file_where(session, enrollment, submission, ip)
--            where that send's file is, so the edge function reads only the name the database gives; twenty an
--            hour for a card, with send-finish's reads (the 'finish' limit).
--        student_submit.file_finish(session, enrollment, submission, bytes, sha256 | null, ip)
--            after the edge function has read the stored file and found it a .doc or a Pages file
--            (_shared/kept-file-check.ts): with its size and sha256 the file is ready and the send is handed in
--            by send_finish, as a send of photos is. With no sha256 (refused) the send goes and its file is
--            queued for deletion.
--      Helper no role may call: student_submit._kept_room.
--
-- == What it changes that exists ==
-- It calls public._work_drop_expired (as live has it, or as 2026120101_audio.sql leaves it).
-- Five functions, each patched by exact edits only if it is exactly as live has it (fingerprints below):
--   student_submit._send_begin         a send started by file_start (it says so for its own transaction) may
--                                      have no pages, as a send with writing may
--   public._work_check_send_files      no files is a finish also for a send holding a ready kept file
--   public._submission_json            the teacher's list says kept: {kind, bytes} for a ready .doc or Pages file
--   student_submit.work                the student's list says sent.kept: 'doc' or 'pages'
--   student_submit.teacher_original_link   also answers kind, so the download is named .doc or .pages
-- The bucket's allowed types; submission_original's path check is replaced by one that takes the three endings.
--
-- == What it does to existing rows ==
-- Nothing. submission_original has no rows on live (pre-check below), and the new path check passes every row the
-- old one did.
--
-- == Pre-checks, read-only, on live (Dec 1 2026, 09:20 UTC) ==
--   select count(*) from public.submission_original;                                  -> 0
--   select allowed_mime_types, file_size_limit, public from storage.buckets where id = 'work-originals';
--        -> {application/vnd.openxmlformats-officedocument.wordprocessingml.document}, 20971520, false
--   local-test/keep-pages-doc-live-fingerprints.sql                                     -> no rows
--
-- == What applying it accepts ==
-- Nothing changes for anyone until the edge function (its three new routes) is deployed and the app released
-- with the build flag keepFile on. After that, a student can hand in a .doc or a Pages file as it is: it is kept
-- in Canada (this project's storage), only the class's teacher can download it, the teacher can't mark it up in
-- FullVision, and it goes with its submission or by Keep Photos Until, as a kept Word file does. A student may
-- have one such file uploading at a time and 200 MB of them in all; a class 2 GB. No other send, finish or list
-- changes: the patches only add a case that was refused before and a field.
--
-- == What it depends on ==
-- 2026113001 (submission_original and the bucket, as it made them); the functions it calls or patches, each as
-- live has them (the guard checks their md5s). It does not depend on collation, locale, time zone, search path or
-- the applying role: each function pins its own search path, names are compared byte for byte, grants are set
-- explicitly, and the file has no backslash and no non-ASCII character.
--
-- == Locks ==
-- submission_original (access exclusive, to replace the check: it has no rows) and the bucket's row, for
-- a moment. It gives up after five seconds with nothing applied if a long transaction holds one: run it again.
-- One transaction. No lock on assessment.
--
-- == How to apply ==
-- Only on Colin's OK. Tested on a throwaway PostgreSQL 17, ICU en-US and C
-- (local-test/sections/2026-12-01-keep-pages-doc.md).
--   0. local-test/keep-pages-doc-live-fingerprints.sql, read-only. Expected: no rows.
--   1. This whole file as one migration named keep_pages_doc.
--   2. local-test/keep-pages-doc-live-postcheck.sql. Every row ok.
--   3. docs/schema.generated.sql and migrations/baseline/ refreshed from live, then types/database.d.ts.
--   4. The edge function deployed from the commit (docs/migrations.md, "Edge functions").
-- Undo: local-test/keep-pages-doc-undo.sql (refuses while a .doc or Pages file is kept; then puts every function,
-- the bucket and the table back byte for byte).
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $guard$
declare
    _f   record;
    _md5 text;
    _me  oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    if to_regclass('public.submission_original') is null then
        raise exception 'public.submission_original is not there (2026113001 first). Nothing was changed.';
    end if;
    if (select relowner from pg_class where oid = to_regclass('public.submission_original')) is distinct from _me
       or not has_schema_privilege('student_submit', 'create') then
        raise exception 'Run this as the owner of public.submission_original (% is not). Nothing was changed.', current_user;
    end if;
    -- What the new code calls, as live has it.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relied
            ('student_submit.send_finish(text,uuid,uuid,jsonb,text)', 'f9a5a0b8a32f4f4d11e8a0715472db6a'),
            ('student_submit._send_session(text,uuid)', 'c39242f54850eeeada19945ac8123644'),
            ('student_submit._session_class(text,uuid)', '1ae94981ff32f804d12079a24bd7b41a'),
            ('student_submit._write_limit(uuid,text,integer)', 'c2edfa96402a2eb7a839db3c106e11a9'),
            ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
            ('public._work_hold()', 'e0479f5f0ab703fd3cd77f677ec34eb2')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- Called, not patched: as live has it, or as 2026120101_audio.sql leaves it (that file may be applied first).
    if coalesce(md5(pg_get_functiondef(to_regprocedure('public._work_drop_expired(uuid)'))), 'absent')
       not in ('0cc9377e8d263f9ce991a04e0d970266', '659e74fa25d56fbbb1f154e23a1e5e5e') then
        raise exception 'public._work_drop_expired(uuid) is not a definition this migration was tested against. Nothing was changed.';
    end if;
    -- Patched: as live has them, or as this file leaves them (a second run).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('student_submit._send_begin(text,text,uuid,uuid,jsonb,text,text,uuid,integer)', '3fb68d3590a8d265c9343d3743589131', 'ac971be89e84e18103eea2e7be220ab6'),
            ('public._work_check_send_files(uuid,jsonb)', '69c4c4be2414afec4c99b428846a2cf3', '14dbca114cd45cbf7e0a462fd8e21c15'),
            ('public._submission_json(uuid)', 'fe00bc0b12796163e57c273831213cae', '23f9fc6b3022f46b88ee2733c2b2adc2'),
            ('student_submit.work(text,uuid,text)', '2f8c6e8f284e051320620700bc6b054d', '99e40fcbb96e14a007e674d99adc0f31'),
            ('student_submit.teacher_original_link(uuid,uuid)', '7625badf0a9f01c17cf8b1881965976c', 'a714a04ebd64eef0459b4fab7a9acf8d')
            -- FINGERPRINTS-END
        ) as v(fn, before, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.before and _md5 <> _f.becomes then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.before;
        end if;
    end loop;
    -- New: absent, or as this file leaves them.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN new
            ('student_submit._kept_room(uuid,uuid,uuid,bigint)', 'fd0fdede08ca709edea71d98992a1308'),
            ('student_submit.file_start(text,uuid,uuid,text,text,bigint,text,text,uuid,text)', 'cc05cace07fec4df9a40e39f457019dd'),
            ('student_submit.file_where(text,uuid,uuid,text)', '1583a32cd1b682950d6e52453ea1a23d'),
            ('student_submit.file_finish(text,uuid,uuid,bigint,text,text)', '5d4afbe996c100c4692233673704a0be')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> 'absent' and _md5 <> _f.becomes then
            raise exception '% already exists and is not as this file leaves it (found %). Nothing was changed.', _f.fn, _md5;
        end if;
    end loop;
    if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'student_submit' and p.proname in ('_kept_room', 'file_start', 'file_where', 'file_finish')
                  and p.oid not in (select coalesce(to_regprocedure(s)::oid, 0) from unnest(array[
                      'student_submit._kept_room(uuid,uuid,uuid,bigint)',
                      'student_submit.file_start(text,uuid,uuid,text,text,bigint,text,text,uuid,text)',
                      'student_submit.file_where(text,uuid,uuid,text)',
                      'student_submit.file_finish(text,uuid,uuid,bigint,text,text)']) s)) then
        raise exception 'a function with one of this file''s names and other arguments is there. Nothing was changed.';
    end if;
    -- The table: as 2026113001 made it (its columns, by name and type, in order; the path check below).
    if (select string_agg(a.attname || ' ' || format_type(a.atttypid, a.atttypmod), ', ' order by a.attnum)
          from pg_attribute a where a.attrelid = to_regclass('public.submission_original') and a.attnum > 0 and not a.attisdropped)
       is distinct from 'submission_id uuid, course_id uuid, path text, status text, bytes bigint, sha256 text, added_by text, started_at timestamp with time zone, ready_at timestamp with time zone' then
        raise exception 'public.submission_original is not as 2026113001 made it. Nothing was changed.';
    end if;
    if (select pg_get_constraintdef(c.oid) from pg_constraint c
         where c.conrelid = to_regclass('public.submission_original') and c.conname = 'submission_original_path_shape')
       not in ('CHECK ((path = ((((course_id)::text || ''/''::text) || (submission_id)::text) || ''.docx''::text)))',
               'CHECK ((((path = ((((course_id)::text || ''/''::text) || (submission_id)::text) || ''.docx''::text)) OR (path = ((((course_id)::text || ''/''::text) || (submission_id)::text) || ''.doc''::text))) OR (path = ((((course_id)::text || ''/''::text) || (submission_id)::text) || ''.pages''::text))))') then
        raise exception 'submission_original_path_shape is not as 2026113001 made it. Nothing was changed.';
    end if;
    -- The bucket: as 2026113001 made it, or as this file leaves it. (Absent only on a database rebuilt from the
    -- repo, where Storage's rows are not made: then there is nothing to change.)
    if exists (select 1 from storage.buckets b where b.id = 'work-originals')
       and not exists (select 1 from storage.buckets b where b.id = 'work-originals' and not b.public
                     and b.file_size_limit = 20971520
                     and b.allowed_mime_types in (
                         array['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
                         array['application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                               'application/msword', 'application/vnd.apple.pages'])) then
        raise exception 'the bucket work-originals is not as 2026113001 made it. Nothing was changed.';
    end if;
    if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                    and policyname = 'fv_work_originals_closed' and permissive = 'RESTRICTIVE') then
        raise exception 'the bucket work-originals is not closed by fv_work_originals_closed. Nothing was changed.';
    end if;
end
$guard$;

-- == 1. The bucket also takes the older Word type and the Pages type ==
update storage.buckets
   set allowed_mime_types = array['application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                                  'application/msword', 'application/vnd.apple.pages']
 where id = 'work-originals'
   and allowed_mime_types is distinct from array['application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                                                 'application/msword', 'application/vnd.apple.pages'];

-- == 2. A kept file's name ends with its kind: .docx, .doc or .pages ==
alter table public.submission_original drop constraint if exists submission_original_path_shape;
alter table public.submission_original
    add constraint submission_original_path_shape check (path in (course_id::text || '/' || submission_id::text || '.docx',
                                                                  course_id::text || '/' || submission_id::text || '.doc',
                                                                  course_id::text || '/' || submission_id::text || '.pages'));

-- == 3. A send of a kept file alone, for the edge function only (service_role) ==
-- The edge function checks the stored bytes before a finish: an OLE compound file holding a WordDocument stream
-- (.doc), or a zip holding Index/Document.iwa or index.xml (.pages); nothing else, nothing macro-enabled, within
-- 20 MB (supabase/functions/_shared/kept-file-check.ts). These functions hold the rules about the send.

create or replace function student_submit._kept_room(p_course_id uuid, p_enrollment_id uuid, p_assessment_id uuid,
                                                    p_bytes bigint)
 returns text
 language sql
 stable security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
    -- Room for one more kept .doc or Pages file: null, or why not. What counts is every ready kept file and every
    -- one still uploading within the two-hour hold, at the size its start declared (the most it may be), so files
    -- on their way up cannot fill the room and abandoned ones stop counting. This student's unfinished send for the
    -- same piece is left out: _send_begin drops it for the new one.
    --   one_at_a_time  this student has a kept file uploading for another piece
    --   student_full   this student's kept files would pass 200 MB
    --   class_full     the class's kept files would pass 2 GB
    with kept as (
        select o.bytes, s.enrollment_id, o.status
          from submission_original o join submission s on s.id = o.submission_id
         where o.course_id = p_course_id and split_part(o.path, '.', 2) <> 'docx'
           and (o.status = 'ready' or o.started_at > now() - _work_hold())
           and not (o.status = 'uploading' and s.enrollment_id = p_enrollment_id and s.assessment_id = p_assessment_id))
    select case
        when exists (select 1 from kept where enrollment_id = p_enrollment_id and status = 'uploading') then 'one_at_a_time'
        when (select coalesce(sum(bytes), 0) from kept where enrollment_id = p_enrollment_id) + p_bytes > 209715200 then 'student_full'
        when (select coalesce(sum(bytes), 0) from kept) + p_bytes > 2147483648 then 'class_full'
    end;
$function$;

create or replace function student_submit.file_start(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid,
                                                     p_intent text, p_kind text, p_bytes bigint, p_note text,
                                                     p_followed_plan text, p_request_id uuid, p_ip_hash text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- Send Just the File (2026120106): a .doc or a Pages file handed in alone, with no pages and no writing, through
-- _send_begin as a send of photos is started (new or replace; the same request id replays). Answers the one name
-- to upload the file to; file_finish hands it in once the edge function has checked the stored bytes.
declare
    _in  jsonb;
    _r   jsonb;
    _id  uuid;
    _sub submission%rowtype;
    _o   submission_original%rowtype;
    _no  text;
begin
    if p_intent is null or p_intent not in ('new', 'replace') then
        raise exception 'intent must be new or replace' using errcode = '22023';
    end if;
    if p_kind is null or p_kind not in ('doc', 'pages') then
        raise exception 'kind must be doc or pages' using errcode = '22023';
    end if;
    if p_bytes is null or p_bytes not between 1 and 20971520 then
        raise exception 'a kept file is 1 byte to 20 MB' using errcode = '22023';
    end if;
    _in := _send_session(p_session_token, p_enrollment_id);
    if _in ? 'error' then
        return jsonb_build_object('ok', false, 'error', _in->>'error');
    end if;
    -- The class's lock, first, as _send_begin takes it: the room kept files hold is asked under it, after the
    -- class's sends not finished in two hours are dropped (their files queued), so they never hold room.
    perform _grade_return_lock_first((_in->>'course_id')::uuid);
    perform _work_drop_expired((_in->>'course_id')::uuid);
    if p_request_id is not null
       and not exists (select 1 from submission s
                        where s.assessment_id = p_assessment_id and s.enrollment_id = p_enrollment_id
                          and s.sent_by = 'student' and s.request_id = p_request_id) then
        _no := _kept_room((_in->>'course_id')::uuid, p_enrollment_id, p_assessment_id, p_bytes);
        if _no is not null then
            return jsonb_build_object('ok', false, 'error', _no);
        end if;
    end if;
    -- _send_begin takes a send with no pages only from here (or with writing): said for this transaction only.
    perform set_config('fv.send_kept_file', 'on', true);
    _r := _send_begin(p_intent, p_session_token, p_enrollment_id, p_assessment_id, '[]'::jsonb, p_note,
                      p_followed_plan, p_request_id, null);
    perform set_config('fv.send_kept_file', '', true);
    if not coalesce((_r->>'ok')::boolean, false) then
        return _r;
    end if;
    _id := (_r->>'submission_id')::uuid;
    select * into _sub from submission where id = _id;
    select * into _o from submission_original where submission_id = _id;
    if _r->>'state' = 'sent' then
        -- The same request, already handed in.
        return jsonb_build_object('ok', true, 'replayed', true, 'submission_id', _id, 'state', 'sent');
    end if;
    if _o.submission_id is null then
        if exists (select 1 from submission_file f where f.submission_id = _id)
           or exists (select 1 from submission_writing w where w.submission_id = _id) then
            -- A request id already used for a send of pages or writing.
            return jsonb_build_object('ok', false, 'error', 'not_found');
        end if;
        insert into submission_original (submission_id, course_id, path, status, bytes, added_by)
        values (_id, _sub.course_id, _sub.course_id::text || '/' || _id::text || '.' || p_kind, 'uploading', p_bytes,
                'student')
        returning * into _o;
    elsif split_part(_o.path, '.', 2) <> p_kind then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    return jsonb_build_object('ok', true, 'replayed', coalesce((_r->>'replayed')::boolean, false), 'submission_id', _id,
                              'state', 'sending', 'late', _sub.is_late, 'bucket', 'work-originals', 'path', _o.path,
                              'finish_by', _sub.created_at + _work_hold());
end;
$function$;

create or replace function student_submit.file_where(p_session_token text, p_enrollment_id uuid, p_submission_id uuid,
                                                     p_ip_hash text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- Before a finish: where this student's unfinished send's kept file is (the edge function reads it from there
-- only), and its kind. Twenty an hour for a card, with send-finish's reads.
declare
    _in jsonb;
    _r  jsonb;
    _no jsonb;
begin
    if p_submission_id is null then
        raise exception 'a submission is needed' using errcode = '22023';
    end if;
    _in := _send_session(p_session_token, p_enrollment_id);
    if _in ? 'error' then
        return jsonb_build_object('ok', false, 'error', _in->>'error');
    end if;
    select jsonb_build_object('ok', true, 'bucket', 'work-originals', 'path', o.path, 'kind', split_part(o.path, '.', 2))
      into _r
      from submission s join submission_original o on o.submission_id = s.id
     where s.id = p_submission_id and s.enrollment_id = p_enrollment_id and s.course_id = (_in->>'course_id')::uuid
       and s.sent_by = 'student' and s.state = 'sending' and s.created_at >= now() - _work_hold()
       and o.status = 'uploading' and split_part(o.path, '.', 2) <> 'docx';
    if _r is null then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    _no := _write_limit((_in->>'card_id')::uuid, 'finish', 20);
    if _no is not null then
        return _no;
    end if;
    return _r;
end;
$function$;

create or replace function student_submit.file_finish(p_session_token text, p_enrollment_id uuid, p_submission_id uuid,
                                                      p_bytes bigint, p_sha256 text, p_ip_hash text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- The edge function read the stored file. With its size (no more than the start declared) and sha256 (a .doc or
-- Pages file it accepts) the file is ready and the send is handed in by send_finish; with none (refused) the send goes, and its file is queued
-- for deletion by submission_original's trigger.
declare
    _in jsonb;
    _o  submission_original%rowtype;
    _s  submission%rowtype;
begin
    if p_submission_id is null then
        raise exception 'a submission is needed' using errcode = '22023';
    end if;
    if p_sha256 is not null and (p_sha256 !~ '^[0-9a-f]{64}$' or p_bytes is null or p_bytes not between 1 and 20971520) then
        raise exception 'a finish is the stored size and its sha256' using errcode = '22023';
    end if;
    _in := _send_session(p_session_token, p_enrollment_id);
    if _in ? 'error' then
        return jsonb_build_object('ok', false, 'error', _in->>'error');
    end if;
    perform _grade_return_lock_first((_in->>'course_id')::uuid);
    select * into _s from submission
     where id = p_submission_id and enrollment_id = p_enrollment_id and course_id = (_in->>'course_id')::uuid
       and sent_by = 'student';
    select * into _o from submission_original where submission_id = _s.id and split_part(path, '.', 2) <> 'docx';
    if _s.id is null or _o.submission_id is null then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    if _s.state = 'sent' or _o.status = 'ready' then
        -- Ready already: send_finish hands it in, or answers the same finish again.
        return student_submit.send_finish(p_session_token, p_enrollment_id, _s.id, '[]'::jsonb, p_ip_hash);
    end if;
    if _s.created_at < now() - _work_hold() then
        -- It could be finished for two hours after its start and no longer: it goes, and its file is queued.
        -- Start again.
        perform set_config('fv.work_removal_reason', 'expired', true);
        delete from submission where id = _s.id and state = 'sending';
        perform set_config('fv.work_removal_reason', '', true);
        return jsonb_build_object('ok', false, 'error', 'expired');
    end if;
    -- Never more than its start declared (the room was counted at that size): refused like bad bytes.
    if p_sha256 is null or p_bytes > _o.bytes then
        perform set_config('fv.work_removal_reason', 'refused', true);
        delete from submission where id = _s.id and state = 'sending';
        perform set_config('fv.work_removal_reason', '', true);
        return jsonb_build_object('ok', false, 'error', 'not_kept');
    end if;
    update submission_original set status = 'ready', bytes = p_bytes, sha256 = p_sha256, ready_at = now()
     where submission_id = _s.id;
    return student_submit.send_finish(p_session_token, p_enrollment_id, _s.id, '[]'::jsonb, p_ip_hash);
end;
$function$;

revoke all on function student_submit._kept_room(uuid, uuid, uuid, bigint) from public, anon, authenticated, service_role;
revoke all on function student_submit.file_start(text, uuid, uuid, text, text, bigint, text, text, uuid, text),
    student_submit.file_where(text, uuid, uuid, text),
    student_submit.file_finish(text, uuid, uuid, bigint, text, text)
    from public, anon, authenticated, service_role;
grant execute on function student_submit.file_start(text, uuid, uuid, text, text, bigint, text, text, uuid, text),
    student_submit.file_where(text, uuid, uuid, text),
    student_submit.file_finish(text, uuid, uuid, bigint, text, text)
    to service_role;
do $login$
begin
    -- The student-submit login (2026112402), where it exists: the three, as it was given the others.
    if exists (select 1 from pg_roles where rolname = 'fv_student_submit') then
        grant execute on function student_submit.file_start(text, uuid, uuid, text, text, bigint, text, text, uuid, text),
            student_submit.file_where(text, uuid, uuid, text),
            student_submit.file_finish(text, uuid, uuid, bigint, text, text)
            to fv_student_submit;
    end if;
end
$login$;

-- == 4. Five existing functions, each patched by exact edits from the body the guard checked ==
do $patch$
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
    if md5(_def) = (select v.becomes from (values
        -- FINGERPRINTS-BEGIN patched
        ('student_submit._send_begin(text,text,uuid,uuid,jsonb,text,text,uuid,integer)', 'ac971be89e84e18103eea2e7be220ab6'),
        ('public._work_check_send_files(uuid,jsonb)', '14dbca114cd45cbf7e0a462fd8e21c15'),
        ('public._submission_json(uuid)', '23f9fc6b3022f46b88ee2733c2b2adc2'),
        ('student_submit.work(text,uuid,text)', '99e40fcbb96e14a007e674d99adc0f31'),
        ('student_submit.teacher_original_link(uuid,uuid)', 'a714a04ebd64eef0459b4fab7a9acf8d')
        -- FINGERPRINTS-END
        ) as v(fn, becomes) where v.fn = _fn) then
      continue;   -- a second run: already as this file leaves it
    end if;
    for i in 1 .. array_length(_edits, 1) loop
      if _edits[i][1] = _fn then
        _hits := (length(_def) - length(replace(_def, _edits[i][2], ''))) / length(_edits[i][2]);
        if _hits <> 1 then
          raise exception '% has % matches for an edit, expected 1. Nothing was changed.', _fn, _hits;
        end if;
        _def := replace(_def, _edits[i][2], _edits[i][3]);
      end if;
    end loop;
    execute _def;
  end loop;
end
$patch$;

-- == 5. Everything came out as written ==
do $lastcheck$
declare
    _f record;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN check
            ('student_submit._kept_room(uuid,uuid,uuid,bigint)', 'fd0fdede08ca709edea71d98992a1308'),
            ('student_submit.file_start(text,uuid,uuid,text,text,bigint,text,text,uuid,text)', 'cc05cace07fec4df9a40e39f457019dd'),
            ('student_submit.file_where(text,uuid,uuid,text)', '1583a32cd1b682950d6e52453ea1a23d'),
            ('student_submit.file_finish(text,uuid,uuid,bigint,text,text)', '5d4afbe996c100c4692233673704a0be'),
            ('student_submit._send_begin(text,text,uuid,uuid,jsonb,text,text,uuid,integer)', 'ac971be89e84e18103eea2e7be220ab6'),
            ('public._work_check_send_files(uuid,jsonb)', '14dbca114cd45cbf7e0a462fd8e21c15'),
            ('public._submission_json(uuid)', '23f9fc6b3022f46b88ee2733c2b2adc2'),
            ('student_submit.work(text,uuid,text)', '99e40fcbb96e14a007e674d99adc0f31'),
            ('student_submit.teacher_original_link(uuid,uuid)', 'a714a04ebd64eef0459b4fab7a9acf8d')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        if coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent') <> _f.becomes then
            raise exception '% did not come out as written. Nothing was changed.', _f.fn;
        end if;
        if has_function_privilege('anon', to_regprocedure(_f.fn), 'execute')
           or has_function_privilege('authenticated', to_regprocedure(_f.fn), 'execute') then
            raise exception '% can be called by a role that should not. Nothing was changed.', _f.fn;
        end if;
    end loop;
    if has_function_privilege('service_role', to_regprocedure('student_submit._kept_room(uuid,uuid,uuid,bigint)'), 'execute')
       or not has_function_privilege('service_role', to_regprocedure('student_submit.file_finish(text,uuid,uuid,bigint,text,text)'), 'execute') then
        raise exception 'the grants did not come out as written. Nothing was changed.';
    end if;
    if exists (select 1 from storage.buckets b where b.id = 'work-originals')
       and not exists (select 1 from storage.buckets b where b.id = 'work-originals' and not b.public and b.file_size_limit = 20971520
                     and b.allowed_mime_types = array['application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                                                      'application/msword', 'application/vnd.apple.pages'])
       or not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                       and policyname = 'fv_work_originals_closed' and permissive = 'RESTRICTIVE')
       or (select pg_get_constraintdef(c.oid) from pg_constraint c
            where c.conrelid = 'public.submission_original'::regclass and c.conname = 'submission_original_path_shape')
          is distinct from 'CHECK ((((path = ((((course_id)::text || ''/''::text) || (submission_id)::text) || ''.docx''::text)) OR (path = ((((course_id)::text || ''/''::text) || (submission_id)::text) || ''.doc''::text))) OR (path = ((((course_id)::text || ''/''::text) || (submission_id)::text) || ''.pages''::text))))'
       or has_table_privilege('authenticated', 'public.submission_original', 'select') then
        raise exception 'the bucket, its policy or the table did not come out as written. Nothing was changed.';
    end if;
end
$lastcheck$;

commit;
