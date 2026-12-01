-- 2026113001_word_files.sql: Word files as writing, by the teacher too, and the original kept for the teacher.
-- APPLIED Dec 1 2026 on Colin's OK, as migration word_files (fingerprints no rows; postcheck all ok).
--
-- == Why ==
-- Colin, Nov 30 2026: "students should be able to upload a word file as a submission, anywhere, really, and it
-- should convert to whatever type of tile is most analogous to the rich text doc that they can create."
-- Colin, Dec 1 2026: "keep the original word file as a download for teachers."
-- docs/plans/word-files-plan.md. A Word file chosen on the student page or in the teacher's Add Work is turned
-- into Write Your Work writing in the browser (shared/word-writing.js); the writing is what students see and
-- teachers grade. This file lets the teacher hand writing in for a student (Add Work), and keeps the Word file
-- itself whole, for the class's teacher to download.
--
-- == What it adds ==
--   1. public.add_student_writing(assessment, enrollment, body, mode, idempotency_key) -> jsonb
--        For the class's teacher (authenticated; fv_owns_assessment and fv_owns_enrollment), under the class
--        lock, answering as start_work_upload does for pages: mode 'new' (nothing in: a submission sent by the
--        teacher holding only the writing; something in: already_sent), 'add' (the writing joins the work in;
--        nothing_sent, on_paper, has_writing), 'replace' (Replace Them: the work in goes, its writing back to
--        the student's draft, its photos queued, the writing takes its place at the same version). The writing
--        is checked by public._writing_plain (22023 for a bad, empty, over-60,000-character or over-600,000-byte
--        body). The same key replays the answer (fv_idem_check / fv_idem_store).
--   2. The bucket work-originals: private, 20 MB a file, only the Word document type. A restrictive policy on
--      storage.objects closes it to every role (anon, authenticated, a student's page): only the student-submit
--      edge function reaches it, with the service key, after it has asked one of the functions below.
--   3. public.submission_original: one row per submission with a kept original (path, status uploading or
--      ready, size, sha256, who added it). Row security on, no grant. A row going, by any path, queues its file
--      in submission_file_removal (bucket work-originals), which the edge function's removal worker empties, as
--      it does for pages; it deletes again once any link has died, so an upload that lands late goes too.
--   4. For the edge function only (service_role, and the login fv_student_submit where it exists):
--        student_submit.original_start(session, enrollment, submission, bytes, ip)
--        student_submit.original_finish(session, enrollment, submission, bytes, sha256 | null, ip)
--            the student's own writing, sent by them in the last two hours
--        student_submit.teacher_original_start(teacher, submission, bytes)
--        student_submit.teacher_original_finish(teacher, submission, bytes, sha256 | null)
--        student_submit.teacher_original_link(teacher, submission)
--            a sent submission in a class of this teacher's (the edge function takes the id from Auth)
--        student_submit.original_where(session, enrollment, submission, ip)
--        student_submit.teacher_original_where(teacher, submission)
--            where an unfinished original is, so the edge function reads only the name the database gives
--      A start answers the one name to upload to (<class>/<submission>.docx) and replaces an unfinished one; an
--      original needs writing on the submission and is one per submission. A finish comes after the edge function
--      has read the stored file and found a Word document it accepts (a zip with [Content_Types].xml and
--      word/document.xml, no macros, within 20 MB): with its measured size and sha256 the original is ready;
--      with no sha256 (refused) the row goes and its file is queued for deletion. Past two hours a finish is
--      refused. The link answers the name of a ready original, with the piece's title and the student's name
--      for the downloaded file; the edge function makes a 60-second link that downloads it, never shows it.
--      Helpers no role may call: _original_begin, _original_end, _original_drop, _original_mine,
--      _original_teachers, _original_uploading, public._submission_original_removed.
--
-- == What it changes that exists ==
-- Three functions, each patched by exact edits only if it is exactly as live has it (migrations/baseline):
--   public._work_drop_expired       also deletes an original still uploading after two hours
--   public._photo_keep_class        Keep Photos Until: an original goes with the class's pages, by the same rule
--   public.get_submission_writing   also answers original_bytes (null when there is no ready original)
--
-- == What it does to existing rows ==
-- Nothing. No row is changed; the new table starts empty; no file is touched.
--
-- == What applying it accepts ==
-- Nothing changes for anyone until the edge function (its five new routes and its removal worker's new bucket)
-- is deployed and the app released. After that, a Word file a student or teacher chooses is kept whole in
-- Canada (this project's storage) for the class's teacher to download, until its submission goes or Keep Photos
-- Until removes it. Students never get an original, their own or another's.
--
-- == What it depends on ==
-- The functions it calls or patches, each as live has them (the guard checks their md5s); 2026112702's
-- submission_writing; storage.buckets and storage.objects as Supabase makes them. It does not depend on
-- collation, locale, time zone, search path or the applying role: each function pins its own search path, names
-- are compared byte for byte, grants are set explicitly, and the file has no backslash and no non-ASCII character.
--
-- == Locks ==
-- submission and storage.buckets for a moment while the table, policy and trigger are made; it gives up after
-- five seconds with nothing applied if a long transaction holds one: run it again. One transaction.
--
-- == How to apply ==
-- Only on Colin's OK. Tested on a throwaway PostgreSQL 17, ICU en-US and C (local-test/README.md,
-- "Word files").
--   0. local-test/word-files-live-fingerprints.sql, read-only. Expected: no rows.
--   1. This whole file as one migration named word_files.
--   2. local-test/word-files-live-postcheck.sql. Every row ok.
--   3. docs/schema.generated.sql and migrations/baseline/ refreshed from live, then types/database.d.ts.
-- Undo: local-test/word-files-undo.sql (refuses while any original is kept; then puts everything back).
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
    if to_regclass('public.submission_writing') is null then
        raise exception 'public.submission_writing is not there (2026112702 first). Nothing was changed.';
    end if;
    if (select relowner from pg_class where oid = to_regclass('public.submission')) is distinct from _me
       or not has_schema_privilege('student_submit', 'create') then
        raise exception 'Run this as the owner of public.submission (% is not). Nothing was changed.', current_user;
    end if;
    -- What the new code calls, as live has it.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relied
            ('public.fv_owns_assessment(uuid)', '9f4c680c35f9f3ac32e8290824707673'),
            ('public.fv_owns_enrollment(uuid)', '728526648388367393162be706f7f9ea'),
            ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
            ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
            ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
            ('public._work_hold()', 'e0479f5f0ab703fd3cd77f677ec34eb2'),
            ('public._work_begin(uuid,uuid,uuid,text,text,uuid,jsonb,text,text,boolean,uuid,uuid)', '658a51b97817bfa115aa8dc048003c26'),
            ('public._writing_plain(jsonb)', 'a3879b9da077187277c9b3a882f6ebab'),
            ('public._writing_back_to_draft(uuid)', 'c555af37199c7cd50d72f73a6e57f777'),
            ('public._submission_json(uuid)', 'fe00bc0b12796163e57c273831213cae'),
            ('student_submit._session_class(text,uuid)', '1ae94981ff32f804d12079a24bd7b41a'),
            ('student_submit._send_session(text,uuid)', 'c39242f54850eeeada19945ac8123644'),
            ('student_submit._write_limit(uuid,text,integer)', 'c2edfa96402a2eb7a839db3c106e11a9')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- Patched: as live has them, or as this file leaves them (a second run).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('public._work_drop_expired(uuid)', '417711d4dadba3966d0358baee0214f0', '0cc9377e8d263f9ce991a04e0d970266'),
            ('public._photo_keep_class(uuid,timestamp with time zone)', '67d1ae88eeacd34543cc0a80f1055991', '08b8b08fa78b80de514b4358cecab1fd'),
            ('public.get_submission_writing(uuid)', '0c6a5dcb8c91f786c6bccfffbe2822ac', 'ee84838d33a1add2cc9e61877b63045d')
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
            ('public.add_student_writing(uuid,uuid,jsonb,text,uuid)', 'f42d98732fdb5b17aadeaae7feaf7c62'),
            ('public._submission_original_removed()', 'f190beebd74cb7e4dd367cc80381b82e'),
            ('student_submit._original_begin(uuid,bigint,text)', '33314bbdf3fec90140b64e610ab4c720'),
            ('student_submit._original_end(uuid,bigint,text)', '6bd10054d7ebd9f273ed323685f6a35b'),
            ('student_submit._original_drop(uuid)', '3d643d8b8ae0f8069160d15f3693e242'),
            ('student_submit._original_mine(text,uuid,uuid)', '290e73e3752dfa8af3bd6abeb9f812e5'),
            ('student_submit._original_teachers(uuid,uuid)', '87da378002ca744cb40e9e7038e78ae6'),
            ('student_submit.original_start(text,uuid,uuid,bigint,text)', 'ee5977f3ef3c016bdac4d470240794f7'),
            ('student_submit.original_finish(text,uuid,uuid,bigint,text,text)', 'c03bf3cdb376939c7bf20a29dee159db'),
            ('student_submit.teacher_original_start(uuid,uuid,bigint)', 'c5a54cd4e9e6cf96029b6158ddaf9e38'),
            ('student_submit.teacher_original_finish(uuid,uuid,bigint,text)', '39163db2a4dff6dd2e0e7293bbafa2f6'),
            ('student_submit.teacher_original_link(uuid,uuid)', '7625badf0a9f01c17cf8b1881965976c'),
            ('student_submit._original_uploading(uuid)', 'fce4f15c0f48807d9bdb91ba2f115ce2'),
            ('student_submit.original_where(text,uuid,uuid,text)', 'dbbc348cb241a419d5ac4028f9f43585'),
            ('student_submit.teacher_original_where(uuid,uuid)', '56f5871ef49baa09d67e534f1dc815f5')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> 'absent' and _md5 <> _f.becomes then
            raise exception '% already exists and is not as this file leaves it (found %). Nothing was changed.', _f.fn, _md5;
        end if;
    end loop;
    if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where (n.nspname, p.proname) in (('public', 'add_student_writing'), ('public', '_submission_original_removed'),
                          ('student_submit', '_original_begin'), ('student_submit', '_original_end'), ('student_submit', '_original_drop'),
                          ('student_submit', '_original_mine'), ('student_submit', '_original_teachers'),
                          ('student_submit', 'original_start'), ('student_submit', 'original_finish'),
                          ('student_submit', 'teacher_original_start'), ('student_submit', 'teacher_original_finish'),
                          ('student_submit', 'teacher_original_link'), ('student_submit', '_original_uploading'),
                          ('student_submit', 'original_where'), ('student_submit', 'teacher_original_where'))
                  and p.oid not in (select coalesce(to_regprocedure(s)::oid, 0) from unnest(array[
                      'public.add_student_writing(uuid,uuid,jsonb,text,uuid)',
                      'public._submission_original_removed()',
                      'student_submit._original_begin(uuid,bigint,text)',
                      'student_submit._original_end(uuid,bigint,text)',
                      'student_submit._original_drop(uuid)',
                      'student_submit._original_mine(text,uuid,uuid)',
                      'student_submit._original_teachers(uuid,uuid)',
                      'student_submit.original_start(text,uuid,uuid,bigint,text)',
                      'student_submit.original_finish(text,uuid,uuid,bigint,text,text)',
                      'student_submit.teacher_original_start(uuid,uuid,bigint)',
                      'student_submit.teacher_original_finish(uuid,uuid,bigint,text)',
                      'student_submit.teacher_original_link(uuid,uuid)',
                      'student_submit._original_uploading(uuid)', 'student_submit.original_where(text,uuid,uuid,text)',
                      'student_submit.teacher_original_where(uuid,uuid)']) s)) then
        raise exception 'a function with one of this file''s names and other arguments is there. Nothing was changed.';
    end if;
    -- The table: absent, or this file's (its columns, by name and type, in order).
    if to_regclass('public.submission_original') is not null
       and (select string_agg(a.attname || ' ' || format_type(a.atttypid, a.atttypmod), ', ' order by a.attnum)
              from pg_attribute a where a.attrelid = to_regclass('public.submission_original') and a.attnum > 0 and not a.attisdropped)
           is distinct from 'submission_id uuid, course_id uuid, path text, status text, bytes bigint, sha256 text, added_by text, started_at timestamp with time zone, ready_at timestamp with time zone' then
        raise exception 'public.submission_original is there and is not this file''s. Nothing was changed.';
    end if;
    -- The bucket: absent, or exactly as this file makes it.
    if exists (select 1 from storage.buckets b where b.id = 'work-originals'
                and (b.public or b.file_size_limit is distinct from 20971520
                     or b.allowed_mime_types is distinct from array['application/vnd.openxmlformats-officedocument.wordprocessingml.document'])) then
        raise exception 'a bucket named work-originals is there and is not private, 20 MB, Word documents only. Nothing was changed.';
    end if;
    if exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                and policyname <> 'fv_work_originals_closed'
                and (coalesce(qual, '') like '%work-originals%' or coalesce(with_check, '') like '%work-originals%')) then
        raise exception 'another policy on storage.objects names work-originals. Nothing was changed.';
    end if;
end
$guard$;

-- == 1. A teacher hands in writing for a student ==
create or replace function public.add_student_writing(p_assessment_id uuid, p_enrollment_id uuid, p_body jsonb,
                                                      p_mode text default 'new', p_idempotency_key uuid default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
-- A teacher hands in writing for a student (2026113001): Add Work with a Word file, turned into writing in the
-- teacher's browser. Answers as start_work_upload does for pages, under the same class lock; see the file's header.
declare
    _cached jsonb;
    _course uuid;
    _sent   submission%rowtype;
    _plain  text;
    _id     uuid;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_assessment(p_assessment_id) then
        raise exception 'assessment not found' using errcode = 'P0002';
    end if;
    select a.course_id into _course from assessment a where a.id = p_assessment_id;
    if not fv_owns_enrollment(p_enrollment_id)
       or not exists (select 1 from enrollment e
                       where e.id = p_enrollment_id and e.course_id = _course and e.withdrawn_at is null) then
        raise exception 'student not found' using errcode = 'P0002';
    end if;
    if coalesce(p_mode, '') not in ('new', 'add', 'replace') then
        raise exception 'mode must be new, add or replace' using errcode = '22023';
    end if;
    -- The writing's rule, before anything is locked: 22023 with a plain message on anything it refuses.
    _plain := _writing_plain(p_body);
    if length(_plain) = 0 then
        raise exception 'the writing is empty' using errcode = '22023';
    end if;
    if length(_plain) > 60000 or octet_length(p_body::text) > 600000 then
        raise exception 'the writing is over 60,000 characters' using errcode = '22023';
    end if;

    perform _grade_return_lock_first(_course);
    -- Asked under the lock: the same request sent twice at once waits here, and the second is a repeat.
    _cached := fv_idem_check(p_idempotency_key, 'add_student_writing');
    if _cached is not null then return _cached; end if;
    if not exists (select 1 from assessment a where a.id = p_assessment_id)
       or not exists (select 1 from enrollment e where e.id = p_enrollment_id and e.withdrawn_at is null) then
        -- deleted while this call waited for the class
        raise exception 'assessment not found' using errcode = 'P0002';
    end if;
    perform _work_drop_expired(_course);
    select * into _sent from submission
     where assessment_id = p_assessment_id and enrollment_id = p_enrollment_id and state = 'sent'
     order by version desc limit 1;
    -- What the screen cannot know for sure when it asks: answers, not errors, and not remembered.
    if p_mode = 'new' and _sent.id is not null then
        return jsonb_build_object('result', 'already_sent', 'submission', _submission_json(_sent.id) - 'intent' - 'target_id');
    end if;
    if p_mode in ('add', 'replace') and _sent.id is null then
        return jsonb_build_object('result', 'nothing_sent');
    end if;
    if p_mode = 'add' and _sent.on_paper then
        return jsonb_build_object('result', 'on_paper', 'submission', _submission_json(_sent.id) - 'intent' - 'target_id');
    end if;
    if p_mode = 'add' and exists (select 1 from submission_writing w where w.submission_id = _sent.id) then
        return jsonb_build_object('result', 'has_writing', 'submission', _submission_json(_sent.id) - 'intent' - 'target_id');
    end if;

    if p_mode = 'add' then
        insert into submission_writing (submission_id, body, plain, chars, draft_rev)
        values (_sent.id, p_body, _plain, length(_plain), null);
        update submission set updated_at = now() where id = _sent.id;
        _id := _sent.id;
    else
        -- An upload this teacher started for the piece and never finished goes, as start_work_upload does.
        perform set_config('fv.work_removal_reason', 'abandoned', true);
        delete from submission
         where assessment_id = p_assessment_id and enrollment_id = p_enrollment_id and state = 'sending' and sent_by = 'teacher';
        perform set_config('fv.work_removal_reason', '', true);
        _id := _work_begin(_course, p_assessment_id, p_enrollment_id, 'teacher', 'new', null, '[]'::jsonb,
                           null, null, false, null, p_idempotency_key);
        insert into submission_writing (submission_id, body, plain, chars, draft_rev)
        values (_id, p_body, _plain, length(_plain), null);
        if p_mode = 'replace' then
            -- Replace Them, as finish_work_upload does it: the student's writing goes back to the draft (a newer
            -- draft is kept), and the work that was in goes with its photos.
            perform _writing_back_to_draft(_sent.id);
            perform set_config('fv.work_removal_reason', 'replace', true);
            delete from submission where id = _sent.id;
            perform set_config('fv.work_removal_reason', '', true);
        end if;
        update submission
           set state = 'sent', version = coalesce(_sent.version, version), sent_at = now(), updated_at = now()
         where id = _id;
    end if;
    _cached := jsonb_build_object('result', 'sent', 'submission', _submission_json(_id) - 'intent' - 'target_id');
    perform fv_idem_store(p_idempotency_key, 'add_student_writing', _cached);
    return _cached;
end;
$function$;

comment on function public.add_student_writing(uuid, uuid, jsonb, text, uuid) is
    'A teacher hands in writing for a student (2026113001): new, add to the work in, or Replace Them, as start_work_upload does for pages.';

revoke all on function public.add_student_writing(uuid, uuid, jsonb, text, uuid) from public, anon, authenticated, service_role;
grant execute on function public.add_student_writing(uuid, uuid, jsonb, text, uuid) to authenticated, service_role;

-- == 2. Where an original is kept: its own private bucket, closed to every role but the edge function's key ==
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('work-originals', 'work-originals', false, 20971520,
        array['application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do nothing;

do $fence$
begin
    if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                    and policyname = 'fv_work_originals_closed') then
        -- Restrictive, for every role: a signed-in teacher, a visitor or a student's page can neither list, read
        -- nor write a file here. Only the student-submit edge function, with the service key, reaches it.
        create policy fv_work_originals_closed on storage.objects as restrictive for all to public
            using (bucket_id is distinct from 'work-originals')
            with check (bucket_id is distinct from 'work-originals');
    end if;
end
$fence$;

-- == 3. The table: one original per submission ==
create table if not exists public.submission_original (
    submission_id uuid primary key references public.submission (id) on delete cascade,
    course_id     uuid not null references public.course (id) on delete cascade,
    path          text not null unique,
    status        text not null check (status in ('uploading', 'ready')),
    bytes         bigint not null check (bytes between 1 and 20971520),
    sha256        text check (sha256 ~ '^[0-9a-f]{64}$'),
    added_by      text not null check (added_by in ('student', 'teacher')),
    started_at    timestamptz not null default now(),
    ready_at      timestamptz,
    constraint submission_original_ready check ((status = 'ready') = (sha256 is not null and ready_at is not null)),
    constraint submission_original_path_shape check (path = course_id::text || '/' || submission_id::text || '.docx')
);
create index if not exists submission_original_course on public.submission_original (course_id);
alter table public.submission_original enable row level security;
revoke all on table public.submission_original from public, anon, authenticated, service_role;
comment on table public.submission_original is
    'The Word file a writing submission came from (2026113001), kept whole in the bucket work-originals for the class''s teacher to download. Reached only through student_submit''s functions, which the edge function calls after checking the file''s bytes.';

create or replace function public._submission_original_removed()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
-- An original going, by any path (its submission unsent, replaced, deleted or expired; its class or teacher
-- purged; Keep Photos Until; an upload not finished in two hours): its file is queued for deletion, as a page is.
-- The queue deletes it again once any link to it has died (link_dies_at), so an upload that lands late goes too.
begin
    insert into submission_file_removal (bucket, path, course_id, reason, link_dies_at)
    values ('work-originals', old.path, old.course_id,
            coalesce(nullif(current_setting('fv.work_removal_reason', true), ''), 'row_deleted'),
            old.started_at + _work_hold() + interval '2 hours 10 minutes')
    on conflict (bucket, path) do update
        set done = false, removed_at = null, tries = 0, last_try_at = null, reason = excluded.reason,
            queued_at = now(), link_dies_at = greatest(submission_file_removal.link_dies_at, excluded.link_dies_at);
    return null;
end;
$function$;
revoke all on function public._submission_original_removed() from public, anon, authenticated, service_role;

do $trigger$
begin
    if not exists (select 1 from pg_trigger where tgrelid = 'public.submission_original'::regclass
                    and tgname = 'submission_original_removed') then
        create trigger submission_original_removed after delete on public.submission_original
            for each row execute function public._submission_original_removed();
    end if;
end
$trigger$;

-- == 5. The original's functions, for the edge function only (service_role) ==
-- The edge function checks who is asking (a student's card session, or a teacher's sign-in through Auth), and
-- the file's bytes before a finish: a zip holding [Content_Types].xml and word/document.xml, no macros, within
-- 20 MB. These functions hold the rules about which submission an original may belong to.

create or replace function student_submit._original_begin(p_submission_id uuid, p_bytes bigint, p_by text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- An original for a sent submission that carries writing and has no original ready: an unfinished one is
-- replaced. Answers the one name to upload to. The caller has checked who may.
declare
    _s submission%rowtype;
begin
    if p_bytes is null or p_bytes not between 1 and 20971520 then
        raise exception 'an original is 1 byte to 20 MB' using errcode = '22023';
    end if;
    select * into _s from submission where id = p_submission_id and state = 'sent';
    if _s.id is null or not exists (select 1 from submission_writing w where w.submission_id = _s.id) then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    perform _grade_return_lock_first(_s.course_id);
    if exists (select 1 from submission_original o where o.submission_id = _s.id and o.status = 'ready') then
        return jsonb_build_object('ok', false, 'error', 'has_original');
    end if;
    perform set_config('fv.work_removal_reason', 'restarted', true);
    delete from submission_original where submission_id = _s.id;
    perform set_config('fv.work_removal_reason', '', true);
    insert into submission_original (submission_id, course_id, path, status, bytes, added_by)
    values (_s.id, _s.course_id, _s.course_id::text || '/' || _s.id::text || '.docx', 'uploading', p_bytes, p_by);
    return jsonb_build_object('ok', true, 'bucket', 'work-originals', 'path', _s.course_id::text || '/' || _s.id::text || '.docx',
                              'finish_by', now() + _work_hold());
end;
$function$;

create or replace function student_submit._original_end(p_submission_id uuid, p_bytes bigint, p_sha256 text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- The edge function read the stored file and found it a Word document: the original is ready, with the size
-- and fingerprint it measured. Past two hours it is not taken (the next expiry deletes it).
declare
    _o submission_original%rowtype;
begin
    if p_sha256 is null or p_sha256 !~ '^[0-9a-f]{64}$' or p_bytes is null or p_bytes not between 1 and 20971520 then
        raise exception 'a finish is the stored size and its sha256' using errcode = '22023';
    end if;
    select * into _o from submission_original where submission_id = p_submission_id for update;
    if _o.submission_id is null then
        return jsonb_build_object('ok', false, 'error', 'gone');
    end if;
    if _o.status = 'ready' then
        return jsonb_build_object('ok', true, 'bytes', _o.bytes);
    end if;
    if _o.started_at < now() - _work_hold() then
        return jsonb_build_object('ok', false, 'error', 'gone');
    end if;
    update submission_original set status = 'ready', bytes = p_bytes, sha256 = p_sha256, ready_at = now()
     where submission_id = p_submission_id;
    return jsonb_build_object('ok', true, 'bytes', p_bytes);
end;
$function$;

create or replace function student_submit._original_drop(p_submission_id uuid)
 returns void
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- The edge function read the stored file and it was not a Word document it accepts: the row goes, and its
-- trigger queues the file for deletion. A ready original is never dropped here.
begin
    perform set_config('fv.work_removal_reason', 'refused', true);
    delete from submission_original where submission_id = p_submission_id and status = 'uploading';
    perform set_config('fv.work_removal_reason', '', true);
end;
$function$;

create or replace function student_submit._original_mine(p_session_token text, p_enrollment_id uuid, p_submission_id uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- A student's own writing, sent by them in the last two hours: null when it is; else the answer.
declare
    _in jsonb := _send_session(p_session_token, p_enrollment_id);
begin
    if _in ? 'error' then
        return jsonb_build_object('ok', false, 'error', _in->>'error');
    end if;
    if not exists (select 1 from submission s
                    where s.id = p_submission_id and s.enrollment_id = p_enrollment_id and s.state = 'sent'
                      and s.sent_by = 'student' and s.sent_at > now() - _work_hold()) then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    return null;
end;
$function$;

create or replace function student_submit.original_start(p_session_token text, p_enrollment_id uuid, p_submission_id uuid, p_bytes bigint, p_ip_hash text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- A student keeps the Word file their writing came from (2026113001): for their own writing, sent in the last
-- two hours. Answers the one name to upload to.
declare
    _no jsonb := _original_mine(p_session_token, p_enrollment_id, p_submission_id);
    _lim jsonb;
begin
    if _no is not null then return _no; end if;
    _lim := _write_limit((_session_class(p_session_token, p_enrollment_id)->>'card_id')::uuid, 'writing', 900);
    if _lim is not null then return _lim; end if;
    return _original_begin(p_submission_id, p_bytes, 'student');
end;
$function$;

create or replace function student_submit.original_finish(p_session_token text, p_enrollment_id uuid, p_submission_id uuid, p_bytes bigint, p_sha256 text, p_ip_hash text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
declare
    _no jsonb := _original_mine(p_session_token, p_enrollment_id, p_submission_id);
begin
    if _no is not null then return _no; end if;
    if p_sha256 is null then
        perform _original_drop(p_submission_id);
        return jsonb_build_object('ok', false, 'error', 'not_word');
    end if;
    return _original_end(p_submission_id, p_bytes, p_sha256);
end;
$function$;

create or replace function student_submit._original_teachers(p_teacher_id uuid, p_submission_id uuid)
 returns boolean
 language sql
 stable security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
    -- The submission is sent, in a class of this teacher's that is not in the trash, and the teacher is not deleted.
    select exists (select 1 from submission s
                     join course c on c.id = s.course_id
                     join teacher t on t.id = c.teacher_id
                    where s.id = p_submission_id and s.state = 'sent' and c.teacher_id = p_teacher_id
                      and c.deleted_at is null and t.deleted_at is null);
$function$;

create or replace function student_submit.teacher_original_start(p_teacher_id uuid, p_submission_id uuid, p_bytes bigint)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- A teacher keeps the Word file of writing they handed in or that is in their class (2026113001). The edge
-- function gives the teacher's id from Auth.
begin
    if not _original_teachers(p_teacher_id, p_submission_id) then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    return _original_begin(p_submission_id, p_bytes, 'teacher');
end;
$function$;

create or replace function student_submit.teacher_original_finish(p_teacher_id uuid, p_submission_id uuid, p_bytes bigint, p_sha256 text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
begin
    if not _original_teachers(p_teacher_id, p_submission_id) then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    if p_sha256 is null then
        perform _original_drop(p_submission_id);
        return jsonb_build_object('ok', false, 'error', 'not_word');
    end if;
    return _original_end(p_submission_id, p_bytes, p_sha256);
end;
$function$;

create or replace function student_submit.teacher_original_link(p_teacher_id uuid, p_submission_id uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- The name of a ready original, for the class's teacher only, with the piece's title and the student's name
-- for the downloaded file's name. The edge function makes a 60-second link that downloads it, never shows it.
declare
    _r jsonb;
begin
    if not _original_teachers(p_teacher_id, p_submission_id) then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    select jsonb_build_object('ok', true, 'bucket', 'work-originals', 'path', o.path, 'bytes', o.bytes,
                              'title', a.title, 'first', st.first_name, 'last', st.last_name)
      into _r
      from submission_original o
      join submission s on s.id = o.submission_id
      join assessment a on a.id = s.assessment_id
      join enrollment e on e.id = s.enrollment_id
      join student st on st.id = e.student_id
     where o.submission_id = p_submission_id and o.status = 'ready';
    return coalesce(_r, jsonb_build_object('ok', false, 'error', 'not_found'));
end;
$function$;

create or replace function student_submit._original_uploading(p_submission_id uuid)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
    -- Where an unfinished original is, for the edge function to read before a finish.
    select coalesce((select jsonb_build_object('ok', true, 'bucket', 'work-originals', 'path', o.path)
                       from submission_original o where o.submission_id = p_submission_id and o.status = 'uploading'),
                    jsonb_build_object('ok', false, 'error', 'gone'));
$function$;

create or replace function student_submit.original_where(p_session_token text, p_enrollment_id uuid, p_submission_id uuid, p_ip_hash text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- Before a student's finish: where their unfinished original is (the edge function reads it from there only).
declare
    _no jsonb := _original_mine(p_session_token, p_enrollment_id, p_submission_id);
begin
    if _no is not null then return _no; end if;
    return _original_uploading(p_submission_id);
end;
$function$;

create or replace function student_submit.teacher_original_where(p_teacher_id uuid, p_submission_id uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
begin
    if not _original_teachers(p_teacher_id, p_submission_id) then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    return _original_uploading(p_submission_id);
end;
$function$;

revoke all on function student_submit._original_begin(uuid, bigint, text), student_submit._original_end(uuid, bigint, text),
    student_submit._original_drop(uuid), student_submit._original_mine(text, uuid, uuid),
    student_submit._original_teachers(uuid, uuid), student_submit._original_uploading(uuid)
    from public, anon, authenticated, service_role;
revoke all on function student_submit.original_start(text, uuid, uuid, bigint, text),
    student_submit.original_finish(text, uuid, uuid, bigint, text, text),
    student_submit.teacher_original_start(uuid, uuid, bigint),
    student_submit.teacher_original_finish(uuid, uuid, bigint, text),
    student_submit.teacher_original_link(uuid, uuid),
    student_submit.original_where(text, uuid, uuid, text), student_submit.teacher_original_where(uuid, uuid)
    from public, anon, authenticated, service_role;
grant execute on function student_submit.original_start(text, uuid, uuid, bigint, text),
    student_submit.original_finish(text, uuid, uuid, bigint, text, text),
    student_submit.teacher_original_start(uuid, uuid, bigint),
    student_submit.teacher_original_finish(uuid, uuid, bigint, text),
    student_submit.teacher_original_link(uuid, uuid),
    student_submit.original_where(text, uuid, uuid, text), student_submit.teacher_original_where(uuid, uuid)
    to service_role;
do $login$
begin
    -- The student-submit login (2026112402), where it exists: the five, as it was given the others.
    if exists (select 1 from pg_roles where rolname = 'fv_student_submit') then
        grant execute on function student_submit.original_start(text, uuid, uuid, bigint, text),
            student_submit.original_finish(text, uuid, uuid, bigint, text, text),
            student_submit.teacher_original_start(uuid, uuid, bigint),
            student_submit.teacher_original_finish(uuid, uuid, bigint, text),
            student_submit.teacher_original_link(uuid, uuid),
            student_submit.original_where(text, uuid, uuid, text), student_submit.teacher_original_where(uuid, uuid)
            to fv_student_submit;
    end if;
end
$login$;

-- == 6. Three existing functions, each patched by exact edits from the body the guard checked ==
--   public._work_drop_expired        also drops an original not finished in two hours
--   public._photo_keep_class         Keep Photos Until: an original goes with the pages, by the same rule
--   public.get_submission_writing    the grader's reader also says whether there is an original, and its size
do $patch$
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
    if md5(_def) = (select v.becomes from (values
        -- FINGERPRINTS-BEGIN patched
        ('public._work_drop_expired(uuid)', '0cc9377e8d263f9ce991a04e0d970266'),
        ('public._photo_keep_class(uuid,timestamp with time zone)', '08b8b08fa78b80de514b4358cecab1fd'),
        ('public.get_submission_writing(uuid)', 'ee84838d33a1add2cc9e61877b63045d')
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

-- == 7. Everything came out as written ==
do $lastcheck$
declare
    _f record;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN check
            ('public.add_student_writing(uuid,uuid,jsonb,text,uuid)', 'f42d98732fdb5b17aadeaae7feaf7c62'),
            ('public._submission_original_removed()', 'f190beebd74cb7e4dd367cc80381b82e'),
            ('student_submit._original_begin(uuid,bigint,text)', '33314bbdf3fec90140b64e610ab4c720'),
            ('student_submit._original_end(uuid,bigint,text)', '6bd10054d7ebd9f273ed323685f6a35b'),
            ('student_submit._original_drop(uuid)', '3d643d8b8ae0f8069160d15f3693e242'),
            ('student_submit._original_mine(text,uuid,uuid)', '290e73e3752dfa8af3bd6abeb9f812e5'),
            ('student_submit._original_teachers(uuid,uuid)', '87da378002ca744cb40e9e7038e78ae6'),
            ('student_submit.original_start(text,uuid,uuid,bigint,text)', 'ee5977f3ef3c016bdac4d470240794f7'),
            ('student_submit.original_finish(text,uuid,uuid,bigint,text,text)', 'c03bf3cdb376939c7bf20a29dee159db'),
            ('student_submit.teacher_original_start(uuid,uuid,bigint)', 'c5a54cd4e9e6cf96029b6158ddaf9e38'),
            ('student_submit.teacher_original_finish(uuid,uuid,bigint,text)', '39163db2a4dff6dd2e0e7293bbafa2f6'),
            ('student_submit.teacher_original_link(uuid,uuid)', '7625badf0a9f01c17cf8b1881965976c'),
            ('student_submit._original_uploading(uuid)', 'fce4f15c0f48807d9bdb91ba2f115ce2'),
            ('student_submit.original_where(text,uuid,uuid,text)', 'dbbc348cb241a419d5ac4028f9f43585'),
            ('student_submit.teacher_original_where(uuid,uuid)', '56f5871ef49baa09d67e534f1dc815f5'),
            ('public._work_drop_expired(uuid)', '0cc9377e8d263f9ce991a04e0d970266'),
            ('public._photo_keep_class(uuid,timestamp with time zone)', '08b8b08fa78b80de514b4358cecab1fd'),
            ('public.get_submission_writing(uuid)', 'ee84838d33a1add2cc9e61877b63045d')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        if coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent') <> _f.becomes then
            raise exception '% did not come out as written. Nothing was changed.', _f.fn;
        end if;
        if not (select prosecdef from pg_proc where oid = to_regprocedure(_f.fn)) then
            raise exception '% is not security definer. Nothing was changed.', _f.fn;
        end if;
        if has_function_privilege('anon', to_regprocedure(_f.fn), 'execute')
           or (_f.fn not in ('public.add_student_writing(uuid,uuid,jsonb,text,uuid)', 'public.get_submission_writing(uuid)') and has_function_privilege('authenticated', to_regprocedure(_f.fn), 'execute')) then
            raise exception '% can be called by a role that should not. Nothing was changed.', _f.fn;
        end if;
    end loop;
    if not has_function_privilege('authenticated', to_regprocedure('public.add_student_writing(uuid,uuid,jsonb,text,uuid)'), 'execute')
       or has_function_privilege('service_role', to_regprocedure('student_submit._original_begin(uuid,bigint,text)'), 'execute')
       or not has_function_privilege('service_role', to_regprocedure('student_submit.teacher_original_link(uuid,uuid)'), 'execute') then
        raise exception 'the grants did not come out as written. Nothing was changed.';
    end if;
    if not (select relrowsecurity from pg_class where oid = 'public.submission_original'::regclass)
       or has_table_privilege('authenticated', 'public.submission_original', 'select')
       or has_table_privilege('anon', 'public.submission_original', 'select')
       or not exists (select 1 from pg_trigger where tgrelid = 'public.submission_original'::regclass and tgname = 'submission_original_removed')
       or not exists (select 1 from storage.buckets b where b.id = 'work-originals' and not b.public and b.file_size_limit = 20971520)
       or not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                       and policyname = 'fv_work_originals_closed' and permissive = 'RESTRICTIVE') then
        raise exception 'the table, its trigger, the bucket or its policy did not come out as written. Nothing was changed.';
    end if;
end
$lastcheck$;

commit;
