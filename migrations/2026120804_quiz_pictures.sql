-- Picture on a Question: a quiz question may show one picture (2026-12-08). NOT APPLIED. Slice T6 of the Quiz Answers
-- Board build (docs/plans/quiz-board-build-plan.md, Stage 4, "T6 Picture storage"; decision
-- docs/decisions/2026-12-05-quiz-type-storage.md 13). After 2026120801 (live); it does not need 2026120802.
--
-- THIS FILE DELETES NOTHING AND CHANGES NO EXISTING ROW OR FUNCTION. It adds one table (empty), one private storage
-- bucket with four policies, and new functions. Nothing that exists is patched.
--
-- == What it is for ==
-- A teacher adds a picture to any quiz question (a graph, a map, a diagram) with a Description for Screen Readers.
-- The teacher's browser makes it at most 1600 px on its long side and saves it again as WebP (JPEG where the browser
-- cannot make WebP: Safari), which drops the photo's location and camera data; 2 MB at most after that. The question
-- names its picture in quiz_question.body.picture, which save_quiz already takes (2026120506). The picture is kept in
-- Canada, in this project's own Storage (ca-central-1); nothing goes to another service. Students see it only through
-- the student-submit edge function, which signs one link for 10 minutes; no public link is ever made.
--
-- == What it adds ==
--   public.quiz_picture       one row a picture: id (made on the teacher's device, a version-4 UUID), its quiz
--                             (assessment_id), its class (course_id), description (1 to 300 characters), mime
--                             (image/webp or image/jpeg), bytes (1 to 2097152), status (uploading, then ready).
--                             Row security on, no policy, no grant: only the functions below read or write it. Gone
--                             with its quiz, its piece and its class (the cascade from quiz).
--   The bucket quiz-pictures  private, 2097152 bytes a file, image/webp and image/jpeg only. A file's name is
--                             <class id>/<piece id>/<picture id>.webp (or .jpg), made in one place (_quiz_picture_path).
--   Four policies on storage.objects, the shape of handout-files' (2026111706):
--     fv_quiz_pictures_read           a signed-in teacher reads the file of a picture of a quiz they own
--     fv_quiz_pictures_upload         and writes one exact name: their picture still uploading, within two hours of
--                                     its start. No policy allows an update or a delete, so no file is overwritten.
--     fv_quiz_pictures_teachers_only  (restricting) only a signed-in teacher passes in this bucket
--     fv_quiz_pictures_fence          (restricting) and only as the two above allow
--   For a signed-in teacher (each write takes p_idempotency_key, fv_idem_check):
--     start_quiz_picture_upload(piece, picture id, description, mime, bytes, key)
--         the row, uploading, with bucket, path and finish_by. The same id on the same quiz again answers the row as
--         it is. Refuses another quiz's id, a bad id, description, type or size, a 101st picture on a quiz, and an
--         id whose file at that name was removed or is queued for removal.
--         First it drops this quiz's pictures left behind: an upload not finished in two hours, and a ready picture
--         no question names a day after its start (the trigger below queues each file).
--     finish_quiz_picture_upload(picture id, key)
--         ready once the file is stored with the row's type within 2 MB (bytes becomes the stored size); else the row
--         with missing: true or bad: true; { id, status: 'gone' } when the picture is not there.
--     set_quiz_picture_description(picture id, description, key)    the row with its new description.
--     list_quiz_pictures(piece)                                     { pictures: [row, ...] }, read only.
--   For the student-submit edge function (service role, and its login fv_student_submit where it exists):
--     student_submit.quiz_picture(session, enrollment, piece, picture id, ip hash)
--         the one file's path, type, size and description, only when the session is the student's class, the quiz
--         is one the student may open or has had returned (student_submit._quiz_window, and not before a Writes
--         Later day), the picture is ready and of that quiz, and a question of the quiz names it.
--   Two triggers:
--     quiz_picture_removed     a picture row going, however (the quiz or piece deleted, the class purged, the sweep
--                              above), queues its file in submission_file_removal (bucket quiz-pictures), as a
--                              removed handout's file is; the edge function's removal worker deletes it.
--     quiz_question_picture    (deferred to the commit) a question's picture taken off, or the question deleted:
--                              when no question of the quiz (archived ones included) names it any more, the picture
--                              row goes. Deferred, so a picture moved from one question to another in one save stays.
--   Helpers nobody is granted, and the two the policies call (signed-in teachers only).
--
-- == What it changes that exists ==
-- Nothing. student_submit.removal_done already asks a queued row's own bucket; save_quiz already takes a picture's
-- id on every kind. The edge function learns the route quiz-picture, passes a question's picture on, and deletes
-- queued files in quiz-pictures (supabase/functions/student-submit).
--
-- == What it does to existing rows ==
-- Nothing. The table starts empty; no question names a picture today (read on live, 2026-12-08: 0).
--
-- == What applying it accepts ==
--   THE EDGE FUNCTION MUST BE DEPLOYED BEFORE THE APP USES THIS: until then a student cannot open a picture, and
--   the removal worker skips a queued picture (the nightly job reports it stuck after six hours). Until the app's
--   release (behind the quizTypes switch, off) nothing adds a picture, so applying this alone is safe.
--   A picture is not checked beyond its type and size. A picture a teacher added and never saved into a question
--   stays until the next picture is added to that quiz a day later, or the quiz or class goes. A class moved to the
--   trash keeps its pictures until the 30-day purge, as its handouts.
--   Since 2026120902 (applied 2026-12-09; docs/decisions/2026-12-08-quiz-picture-sweep.md) the nightly job also
--   deletes, a day after its start, every picture no question of its quiz names, in every class, one in the trash
--   included; only pictures a question names wait for the 30-day purge there.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; the running role owns quiz, quiz_question and
-- student_submit._session_class; 2026120801 is applied; every function it calls is the one it was tested against
-- (md5 of pg_get_functiondef, public on the search path); none of its names is taken (or, on a second run, each is
-- as it leaves it); the table, if there, is as it leaves it; storage.objects has row security on and live's nineteen
-- policies (or those and its own four); a bucket quiz-pictures, if there, has its settings and, before this file,
-- holds no file. Its last step checks everything came out as written.
--
-- == What it does not depend on ==
-- Collation and locale: names and ids are compared under collate "C" or as uuids; nothing is sorted as text. Time
-- zone: the class's day comes from the class's own zone (the window), the two hours and the day from now(). Version:
-- the guard stops on anything but 17. Search path: the file sets its own and every function pins its own. The
-- applying role: its ownership is checked; grants are set by name. No backslash and no non-ASCII character is in the
-- file.
--
-- == Locks ==
-- Making the table with its foreign key takes share row exclusive on quiz until the file commits (a moment); the
-- triggers take share row exclusive on quiz_question and quiz_picture; past five seconds the file stops with "lock
-- timeout" and nothing is applied: run it again. The teacher's writes take the piece (key share), its quiz (key
-- share), the class's lock (_grade_return_lock_first), then the picture, the order save_quiz and confirm_quiz take.
-- The student's path reads only.
--
-- == How to apply ==
-- Only on the owner's OK (rule 1). Tested on a throwaway PostgreSQL 17, ICU en-US and C
-- (local-test/sections/2026-12-08-quiz-pictures.md).
--   0. local-test/quiz-pictures-live-fingerprints.sql, read-only. Expected: no rows.
--   1. local-test/quiz-pictures-live-precheck.sql, read-only. Expected: no rows.
--   2. This whole file as one migration named quiz_pictures.
--   3. local-test/quiz-pictures-live-postcheck.sql. Every row ok.
-- Undo: local-test/quiz-pictures-undo.sql. PART 0 stops new pictures; the rest removes what this file made, refusing
-- while a picture or a queued file is left. The bucket is left (deleted through the Storage API).
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $guard$
declare
    _f   record;
    _md5 text;
    _c   text;
    _b   record;
    _me  oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    if to_regprocedure('student_submit._quiz_window(uuid,uuid,uuid)') is null or to_regclass('public.quiz_write_later') is null then
        raise exception '2026120801_quiz_writes_later.sql is not applied: apply it first. Nothing was changed.';
    end if;
    if (select relowner from pg_class where oid = to_regclass('public.quiz')) is distinct from _me
       or (select relowner from pg_class where oid = to_regclass('public.quiz_question')) is distinct from _me
       or (select proowner from pg_proc where oid = to_regprocedure('student_submit._session_class(text,uuid)')) is distinct from _me
       or not has_schema_privilege('student_submit', 'create') or not has_schema_privilege('fv_private', 'create') then
        raise exception 'Run this as the owner of quiz, quiz_question and student_submit._session_class (% is not). Nothing was changed.', current_user;
    end if;
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relied
            ('public.fv_owns_assessment(uuid)', '9f4c680c35f9f3ac32e8290824707673'),
            ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
            ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
            ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
            ('public._grade_return_lock(uuid)', '530dca441198b1546a4ec4967cd83b9f'),
            ('public._work_hold()', 'e0479f5f0ab703fd3cd77f677ec34eb2'),
            ('public._fv_timezone(text)', '028dfb6cb7ab9cf43e29b0267a65d8d6'),
            ('public._term_last_day(jsonb,date)', '34b133733b06360dbb295ecb19a8ae9d'),
            ('student_submit._session_class(text,uuid)', '1ae94981ff32f804d12079a24bd7b41a'),
            ('student_submit._quiz_window(uuid,uuid,uuid)', '0fc4098c7606df2810d9d8b2c576574f'),
            ('student_submit._listed(public.assessment,date)', 'ee5745a778e8ac1cb56f013d1c3e034e'),
            ('student_submit.removal_batch(integer)', '964eef99a747dc7180d4ad61bd19b1db'),
            ('student_submit.removal_done(bigint[])', '0414f8b4f5b2429c1799dde1a68179d3')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN new
            ('public._quiz_picture_bucket()', '1cbb96831723870e73d8a40832a2cd74'),
            ('public._quiz_picture_max_bytes()', '4ddda914ff9adcfbf76477e207cc7dc7'),
            ('public._quiz_picture_path(uuid,uuid,uuid,text)', 'beedb8f04c87569ba6ce38491332da12'),
            ('fv_private.quiz_picture_path_parts(text)', 'dc9509168224d870893822041877bae5'),
            ('public._quiz_picture_object(text)', 'a5ce20ae0f89494c76291e5302de6c35'),
            ('public._quiz_picture_description(text)', '03214d0b4ef6750db83f3169b18ddebb'),
            ('public._quiz_picture_json(uuid)', 'fe9cc0c811e7428ad429e3d6bf863a56'),
            ('public._quiz_picture_sweep(uuid)', '1ec12d3f29a1a20aee87e4b23c78beb1'),
            ('public._quiz_picture_removed()', '753430c306d8a145ff4e5df697ed2642'),
            ('public._quiz_picture_unlinked()', 'f7e677d141e1b93a0273aeec38d6710c'),
            ('fv_private.quiz_picture_upload_allowed(text)', 'ee258b56699ae3b19d0c93d233d7d283'),
            ('fv_private.quiz_picture_read_allowed(text)', 'dc57584437c2c38897154b93d8dc7db4'),
            ('public.start_quiz_picture_upload(uuid,uuid,text,text,integer,uuid)', '40c40a958de8826cbc3d1d2e4a245eff'),
            ('public.finish_quiz_picture_upload(uuid,uuid)', '9ed0f4d2dff942ce43e4b84e3b6060e9'),
            ('public.set_quiz_picture_description(uuid,text,uuid)', 'e230bc5df2b04a64876d573d1835b238'),
            ('public.list_quiz_pictures(uuid)', '506b00d5f466cfdf2ce876fc010e9cb8'),
            ('student_submit.quiz_picture(text,uuid,uuid,uuid,text)', '08685ffe3dec6e7c8ad3e5c71859e61f')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> 'absent' and _md5 <> _f.becomes then
            raise exception '% already exists, and is not as this file leaves it (found %). Nothing was changed.', _f.fn, _md5;
        end if;
    end loop;
    select string_agg(p.oid::regprocedure::text, ', ' order by p.oid::regprocedure::text collate "C") into _c
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'student_submit', 'fv_private')
       and p.proname in ('_quiz_picture_bucket', '_quiz_picture_max_bytes', '_quiz_picture_path', 'quiz_picture_path_parts',
                         '_quiz_picture_object', 'quiz_picture_upload_allowed', 'quiz_picture_read_allowed', '_quiz_picture_json',
                         '_quiz_picture_description', '_quiz_picture_sweep', '_quiz_picture_removed', '_quiz_picture_unlinked',
                         'start_quiz_picture_upload', 'finish_quiz_picture_upload', 'set_quiz_picture_description',
                         'list_quiz_pictures', 'quiz_picture')
       and p.oid not in (select coalesce(to_regprocedure(s)::oid, 0) from unnest(array[
           'public._quiz_picture_bucket()', 'public._quiz_picture_max_bytes()', 'public._quiz_picture_path(uuid,uuid,uuid,text)',
           'fv_private.quiz_picture_path_parts(text)', 'public._quiz_picture_object(text)',
           'fv_private.quiz_picture_upload_allowed(text)', 'fv_private.quiz_picture_read_allowed(text)',
           'public._quiz_picture_json(uuid)', 'public._quiz_picture_description(text)', 'public._quiz_picture_sweep(uuid)',
           'public._quiz_picture_removed()', 'public._quiz_picture_unlinked()',
           'public.start_quiz_picture_upload(uuid,uuid,text,text,integer,uuid)', 'public.finish_quiz_picture_upload(uuid,uuid)',
           'public.set_quiz_picture_description(uuid,text,uuid)', 'public.list_quiz_pictures(uuid)',
           'student_submit.quiz_picture(text,uuid,uuid,uuid,text)']) s);
    if _c is not null then
        raise exception 'a function with one of this file''s names and other arguments is there (%). Nothing was changed.', _c;
    end if;

    -- The table: absent, or as this file leaves it (a second run).
    if to_regclass('public.quiz_picture') is not null then
        select string_agg(attname || ' ' || format_type(atttypid, atttypmod), ', ' order by attnum) into _c
          from pg_attribute where attrelid = 'public.quiz_picture'::regclass and attnum > 0 and not attisdropped;
        if _c is distinct from 'id uuid, assessment_id uuid, course_id uuid, description text, mime text, bytes integer, status text, created_at timestamp with time zone, updated_at timestamp with time zone' then
            raise exception 'a table public.quiz_picture is there and is not as this file leaves it (found %). Nothing was changed.', _c;
        end if;
    end if;
    if exists (select 1 from pg_trigger t where not t.tgisinternal and t.tgname in ('quiz_question_picture', 'quiz_picture_removed')
                  and t.tgrelid <> all (array[coalesce(to_regclass('public.quiz_picture')::oid, 0), 'public.quiz_question'::regclass::oid])) then
        raise exception 'a trigger with one of this file''s names is on another table. Nothing was changed.';
    end if;

    -- Storage.
    if to_regclass('storage.objects') is null or to_regclass('storage.buckets') is null
       or (select count(*) from pg_attribute where attrelid = to_regclass('storage.buckets') and not attisdropped
              and attname in ('id', 'name', 'public', 'file_size_limit', 'allowed_mime_types')) <> 5
       or (select count(*) from pg_attribute where attrelid = to_regclass('storage.objects') and not attisdropped
              and attname in ('bucket_id', 'name', 'metadata', 'archived_at', 'is_delete_marker')) <> 5 then
        raise exception 'storage.buckets or storage.objects is not the shape this file was written for. Nothing was changed.';
    end if;
    if not (select c.relrowsecurity from pg_class c where c.oid = 'storage.objects'::regclass) then
        raise exception 'storage.objects has row security turned off: every signed-in user could read every file. Nothing was changed.';
    end if;
    select string_agg(p.polname, ', ' order by p.polname collate "C") into _c from pg_policy p where p.polrelid = 'storage.objects'::regclass;
    if _c is distinct from 'fv_bulletin_files_fence, fv_bulletin_files_read, fv_bulletin_files_teachers_only, fv_bulletin_files_upload, fv_handout_files_fence, fv_handout_files_read, fv_handout_files_teachers_only, fv_handout_files_upload, fv_handouts_read, fv_handouts_upload, fv_student_audio_fence, fv_student_audio_read, fv_student_audio_teachers_only, fv_student_photos_fence, fv_student_photos_read, fv_student_photos_teachers_only, fv_student_photos_upload, fv_student_takes_closed, fv_work_originals_closed'
       and _c is distinct from 'fv_bulletin_files_fence, fv_bulletin_files_read, fv_bulletin_files_teachers_only, fv_bulletin_files_upload, fv_handout_files_fence, fv_handout_files_read, fv_handout_files_teachers_only, fv_handout_files_upload, fv_handouts_read, fv_handouts_upload, fv_quiz_pictures_fence, fv_quiz_pictures_read, fv_quiz_pictures_teachers_only, fv_quiz_pictures_upload, fv_student_audio_fence, fv_student_audio_read, fv_student_audio_teachers_only, fv_student_photos_fence, fv_student_photos_read, fv_student_photos_teachers_only, fv_student_photos_upload, fv_student_takes_closed, fv_work_originals_closed' then
        raise exception 'the policies on storage.objects are not the nineteen this file was written against, nor those and its own four (found %). Nothing was changed.', _c;
    end if;
    select b.public, b.file_size_limit, b.allowed_mime_types into _b from storage.buckets b where b.id = 'quiz-pictures';
    if found and (_b.public is distinct from false or _b.file_size_limit is distinct from 2097152
                  or _b.allowed_mime_types is distinct from array['image/webp', 'image/jpeg']) then
        raise exception 'a bucket named quiz-pictures exists and is not private, 2097152 bytes, image/webp and image/jpeg only (found %, %, %). Nothing was changed.',
            _b.public, _b.file_size_limit, _b.allowed_mime_types;
    end if;
    if not exists (select 1 from pg_policy p where p.polrelid = 'storage.objects'::regclass and p.polname = 'fv_quiz_pictures_fence')
       and exists (select 1 from storage.objects o where o.bucket_id = 'quiz-pictures') then
        raise exception 'the bucket quiz-pictures already holds files, and this file has not been applied: something else put them there. Nothing was changed.';
    end if;
end
$guard$;

-- == 1. The table ==
create table if not exists public.quiz_picture (
    id            uuid primary key,
    assessment_id uuid not null references public.quiz (assessment_id) on delete cascade,
    course_id     uuid not null,
    description   text not null check (char_length(description) between 1 and 300),
    mime          text not null check (mime in ('image/webp', 'image/jpeg')),
    bytes         integer not null check (bytes between 1 and 2097152),
    status        text not null default 'uploading' check (status in ('uploading', 'ready')),
    created_at    timestamptz not null default now(),
    updated_at    timestamptz not null default now()
);
create index if not exists quiz_picture_assessment_idx on public.quiz_picture (assessment_id);
alter table public.quiz_picture enable row level security;
revoke all on table public.quiz_picture from public, anon, authenticated, service_role;
comment on table public.quiz_picture is
    'Picture on a Question (2026120804, slice T6): one row a picture of a quiz; a question names it in body.picture. Its file is <course_id>/<assessment_id>/<id>.webp or .jpg in the bucket quiz-pictures. Only the functions read or write it.';

-- == 2. Where a picture is ==
create or replace function public._quiz_picture_bucket()
 returns text
 language sql
 immutable
 set search_path to 'public', 'pg_temp'
as $function$
    select 'quiz-pictures'::text;
$function$;

create or replace function public._quiz_picture_max_bytes()
 returns integer
 language sql
 immutable
 set search_path to 'public', 'pg_temp'
as $function$
    select 2097152;
$function$;

-- The one place a picture's name is made: <class>/<piece>/<picture>.webp, or .jpg for a JPEG.
create or replace function public._quiz_picture_path(p_course_id uuid, p_assessment_id uuid, p_id uuid, p_mime text)
 returns text
 language sql
 immutable
 set search_path to 'public', 'pg_temp'
as $function$
    select p_course_id::text || '/' || p_assessment_id::text || '/' || p_id::text
           || case p_mime when 'image/webp' then '.webp' else '.jpg' end
     where p_mime in ('image/webp', 'image/jpeg');
$function$;

-- A name's parts when it is exactly a picture's (lower-case ids), and no row otherwise.
create or replace function fv_private.quiz_picture_path_parts(p_name text)
 returns table (course_id uuid, assessment_id uuid, picture_id uuid, mime text)
 language sql
 immutable
 set search_path to 'public', 'pg_temp'
as $function$
    select m[1]::uuid, m[2]::uuid, m[3]::uuid, case m[4] when 'webp' then 'image/webp' else 'image/jpeg' end
      from regexp_match(p_name, '^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})[.](webp|jpg)$') m
     where m is not null;
$function$;

-- The stored file of a name in quiz-pictures: its size and type, or no row.
create or replace function public._quiz_picture_object(p_path text)
 returns table (bytes bigint, mimetype text)
 language sql
 stable
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
    select nullif(o.metadata->>'size', '')::bigint, o.metadata->>'mimetype'
      from storage.objects o
     where o.bucket_id = public._quiz_picture_bucket()
       and o.name = p_path collate "C"
       and o.archived_at is null
       and not o.is_delete_marker
     limit 1;
$function$;

-- A description as kept: ASCII white space off either end (the same under every collation); null when that leaves
-- nothing or more than 300 characters.
create or replace function public._quiz_picture_description(p_text text)
 returns text
 language sql
 immutable
 set search_path to 'public', 'pg_temp'
as $function$
    select t from (select btrim(coalesce(p_text, ''), ' ' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13)) as t) x
     where char_length(t) between 1 and 300;
$function$;

-- One row as the teacher's browser is given it.
create or replace function public._quiz_picture_json(p_id uuid)
 returns jsonb
 language sql
 stable
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
    select jsonb_build_object('id', p.id, 'assessment_id', p.assessment_id, 'description', p.description, 'mime', p.mime,
                              'bytes', p.bytes, 'status', p.status,
                              'path', _quiz_picture_path(p.course_id, p.assessment_id, p.id, p.mime),
                              'created_at', p.created_at, 'updated_at', p.updated_at)
           || case when p.status = 'uploading' then jsonb_build_object('finish_by', p.created_at + _work_hold())
                   else '{}'::jsonb end
      from quiz_picture p
     where p.id = p_id;
$function$;

-- What a quiz left behind: an upload not finished in two hours, and a ready picture no question of the quiz names
-- (archived ones included) a day after its start. Each row's file is queued by the trigger. How many went.
create or replace function public._quiz_picture_sweep(p_assessment_id uuid)
 returns integer
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
    _n int;
begin
    delete from quiz_picture p
     where p.assessment_id = p_assessment_id
       and ((p.status = 'uploading' and p.created_at < now() - _work_hold())
         or (p.status = 'ready' and p.created_at < now() - interval '1 day'
             and not exists (select 1 from quiz_question q
                              where q.assessment_id = p.assessment_id
                                and (q.body->>'picture') = p.id::text collate "C")));
    get diagnostics _n = row_count;
    return _n;
end;
$function$;

-- == 3. What the storage policies ask ==
-- May the signed-in teacher write this exact name? Only the file of a picture of a quiz they own that is still
-- uploading and within two hours of its start.
create or replace function fv_private.quiz_picture_upload_allowed(p_name text)
 returns boolean
 language sql
 stable
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
    select (select auth.uid()) is not null
       and exists (select 1
                     from fv_private.quiz_picture_path_parts(p_name) h
                     join quiz_picture p on p.id = h.picture_id
                    where p.course_id = h.course_id and p.assessment_id = h.assessment_id and p.mime = h.mime
                      and p.status = 'uploading'
                      and p.created_at >= now() - _work_hold()
                      and fv_owns_assessment(p.assessment_id));
$function$;

-- May the signed-in teacher read this name? The file of a picture of a quiz they own.
create or replace function fv_private.quiz_picture_read_allowed(p_name text)
 returns boolean
 language sql
 stable
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
    select (select auth.uid()) is not null
       and exists (select 1
                     from fv_private.quiz_picture_path_parts(p_name) h
                     join quiz_picture p on p.id = h.picture_id
                    where p.course_id = h.course_id and p.assessment_id = h.assessment_id and p.mime = h.mime
                      and fv_owns_assessment(p.assessment_id));
$function$;

-- == 4. The triggers ==
-- A picture row going, by any path, queues its file for deletion from storage in the same transaction.
create or replace function public._quiz_picture_removed()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
begin
    insert into submission_file_removal (bucket, path, course_id, reason, link_dies_at)
    values (_quiz_picture_bucket(), _quiz_picture_path(old.course_id, old.assessment_id, old.id, old.mime), old.course_id,
            coalesce(nullif(current_setting('fv.quiz_picture_removal_reason', true), ''), 'quiz_picture_removed'),
            now() + interval '10 minutes')
    on conflict (bucket, path) do nothing;
    return null;
end;
$function$;

-- A question's picture taken off or the question deleted (run at the commit): when no question of the quiz names the
-- picture any more, it goes.
create or replace function public._quiz_picture_unlinked()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
    _was text := old.body->>'picture';
begin
    if _was is null or _was !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        return null;
    end if;
    if tg_op = 'UPDATE' and (new.body->>'picture') is not distinct from _was then
        return null;
    end if;
    delete from quiz_picture p
     where p.id = _was::uuid and p.assessment_id = old.assessment_id
       and not exists (select 1 from quiz_question q
                        where q.assessment_id = old.assessment_id and (q.body->>'picture') = _was collate "C");
    return null;
end;
$function$;

drop trigger if exists quiz_picture_removed on public.quiz_picture;
create trigger quiz_picture_removed after delete on public.quiz_picture
    for each row execute function public._quiz_picture_removed();

drop trigger if exists quiz_question_picture on public.quiz_question;
create constraint trigger quiz_question_picture after update of body or delete on public.quiz_question
    deferrable initially deferred
    for each row when (old.body ? 'picture')
    execute function public._quiz_picture_unlinked();

-- == 5. The teacher's functions ==
-- Add Picture, first step: the row and the one name the browser may upload to, for two hours.
create or replace function public.start_quiz_picture_upload(p_assessment_id uuid, p_picture_id uuid, p_description text,
                                                            p_mime text, p_bytes integer, p_idempotency_key uuid default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
    _cached jsonb;
    _course uuid;
    _desc   text := _quiz_picture_description(p_description);
    _p      quiz_picture%rowtype;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_assessment(p_assessment_id) then
        raise exception 'quiz not found' using errcode = 'P0002';
    end if;
    if p_picture_id is null or p_picture_id::text !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
        raise exception 'a picture''s id is a version-4 UUID' using errcode = '22023';
    end if;
    if _desc is null then
        raise exception 'a Description for Screen Readers is 1 to 300 characters' using errcode = '22023';
    end if;
    if p_mime is null or p_mime not in ('image/webp', 'image/jpeg') then
        raise exception 'a picture is kept as WebP or JPEG' using errcode = '22023';
    end if;
    if p_bytes is null or p_bytes < 1 or p_bytes > _quiz_picture_max_bytes() then
        raise exception 'a picture can be 2 MB at most' using errcode = '22023';
    end if;
    -- The piece, its quiz, then the class's lock, as save_quiz and confirm_quiz take them.
    select a.course_id into _course from assessment a where a.id = p_assessment_id for key share;
    perform 1 from quiz z where z.assessment_id = p_assessment_id for key share;
    if not found then
        raise exception 'quiz not found' using errcode = 'P0002';
    end if;
    perform _grade_return_lock_first(_course);
    _cached := fv_idem_check(p_idempotency_key, 'start_quiz_picture_upload');
    if _cached is not null then return _cached; end if;
    perform _quiz_picture_sweep(p_assessment_id);
    select * into _p from quiz_picture where id = p_picture_id for update;
    if found and _p.assessment_id <> p_assessment_id then
        raise exception 'picture not found' using errcode = 'P0002';
    end if;
    if not found then
        -- A picture's id is made on the teacher's device, so it can come back: never at a name whose file was removed
        -- or is queued to be (the queue would delete the live file, or, done, never queue it again).
        if exists (select 1 from submission_file_removal r
                    where r.bucket = _quiz_picture_bucket()
                      and r.path = any (array[_quiz_picture_path(_course, p_assessment_id, p_picture_id, 'image/webp'),
                                              _quiz_picture_path(_course, p_assessment_id, p_picture_id, 'image/jpeg')])) then
            raise exception 'this picture was removed: choose it again' using errcode = '22023';
        end if;
        if (select count(*) from quiz_picture p where p.assessment_id = p_assessment_id) >= 100 then
            raise exception 'a quiz can hold 100 pictures at most' using errcode = '22023';
        end if;
        insert into quiz_picture (id, assessment_id, course_id, description, mime, bytes)
        values (p_picture_id, p_assessment_id, _course, _desc, p_mime, p_bytes);
    end if;
    _cached := _quiz_picture_json(p_picture_id) || jsonb_build_object('bucket', _quiz_picture_bucket());
    perform fv_idem_store(p_idempotency_key, 'start_quiz_picture_upload', _cached);
    return _cached;
end;
$function$;

-- Add Picture, last step: ready only when the file is in storage, typed as the row says and within 2 MB. Otherwise
-- the row comes back still uploading with missing: true (send it again) or bad: true (the stored file is another type
-- or size: it cannot be replaced), and nothing is remembered. A picture that is not there answers { id, status:
-- 'gone' }.
create or replace function public.finish_quiz_picture_upload(p_picture_id uuid, p_idempotency_key uuid default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
    _cached jsonb;
    _aid    uuid;
    _course uuid;
    _p      quiz_picture%rowtype;
    _o      record;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    select p.assessment_id, p.course_id into _aid, _course from quiz_picture p
     where p.id = p_picture_id and fv_owns_assessment(p.assessment_id);
    if _aid is not null then
        perform 1 from assessment a where a.id = _aid for key share;
        perform 1 from quiz z where z.assessment_id = _aid for key share;
        perform _grade_return_lock_first(_course);
    end if;
    _cached := fv_idem_check(p_idempotency_key, 'finish_quiz_picture_upload');
    if _cached is not null then return _cached; end if;
    if _aid is null then
        return jsonb_build_object('id', p_picture_id, 'status', 'gone');
    end if;
    perform _quiz_picture_sweep(_aid);
    select * into _p from quiz_picture where id = p_picture_id for update;
    if not found then
        return jsonb_build_object('id', p_picture_id, 'status', 'gone');
    end if;
    if _p.status = 'uploading' then
        select o.bytes, o.mimetype into _o from _quiz_picture_object(_quiz_picture_path(_p.course_id, _p.assessment_id, _p.id, _p.mime)) o;
        if not found then
            return _quiz_picture_json(_p.id) || jsonb_build_object('missing', true);
        end if;
        if _o.mimetype is distinct from _p.mime or coalesce(_o.bytes, 0) not between 1 and _quiz_picture_max_bytes() then
            return _quiz_picture_json(_p.id) || jsonb_build_object('bad', true);
        end if;
        update quiz_picture set status = 'ready', bytes = _o.bytes, updated_at = now() where id = _p.id;
    end if;
    _cached := _quiz_picture_json(_p.id);
    perform fv_idem_store(p_idempotency_key, 'finish_quiz_picture_upload', _cached);
    return _cached;
end;
$function$;

-- The Description for Screen Readers changed, the picture kept.
create or replace function public.set_quiz_picture_description(p_picture_id uuid, p_description text,
                                                               p_idempotency_key uuid default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
    _cached jsonb;
    _aid    uuid;
    _course uuid;
    _desc   text := _quiz_picture_description(p_description);
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    select p.assessment_id, p.course_id into _aid, _course from quiz_picture p
     where p.id = p_picture_id and fv_owns_assessment(p.assessment_id);
    if _aid is null then
        raise exception 'picture not found' using errcode = 'P0002';
    end if;
    if _desc is null then
        raise exception 'a Description for Screen Readers is 1 to 300 characters' using errcode = '22023';
    end if;
    perform 1 from assessment a where a.id = _aid for key share;
    perform 1 from quiz z where z.assessment_id = _aid for key share;
    perform _grade_return_lock_first(_course);
    _cached := fv_idem_check(p_idempotency_key, 'set_quiz_picture_description');
    if _cached is not null then return _cached; end if;
    update quiz_picture set description = _desc, updated_at = now()
     where id = p_picture_id and description is distinct from _desc collate "C";
    if not exists (select 1 from quiz_picture where id = p_picture_id) then
        raise exception 'picture not found' using errcode = 'P0002';
    end if;
    _cached := _quiz_picture_json(p_picture_id);
    perform fv_idem_store(p_idempotency_key, 'set_quiz_picture_description', _cached);
    return _cached;
end;
$function$;

-- A quiz's pictures, oldest first, as the Quiz Creator, the card and Class Results read them.
create or replace function public.list_quiz_pictures(p_assessment_id uuid)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_assessment(p_assessment_id) then
        raise exception 'quiz not found' using errcode = 'P0002';
    end if;
    return jsonb_build_object('pictures', coalesce(
        (select jsonb_agg(_quiz_picture_json(p.id) order by p.created_at, p.id)
           from quiz_picture p where p.assessment_id = p_assessment_id), '[]'::jsonb));
end;
$function$;

-- == 6. The student's side ==
-- The one file of a ready picture, for the edge function to sign for 10 minutes. Only for a quiz this student may open
-- or has had returned (the window, and not before a Writes Later day), in the session's own class, when a question
-- of the quiz names it.
create or replace function student_submit.quiz_picture(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid,
                                                       p_picture_id uuid, p_ip_hash text)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
declare
    _in jsonb := _session_class(p_session_token, p_enrollment_id);
    _w  jsonb;
    _p  quiz_picture%rowtype;
begin
    if _in ? 'error' then
        return jsonb_build_object('ok', false, 'error', _in->>'error');
    end if;
    _w := student_submit._quiz_window(p_assessment_id, (_in->>'course_id')::uuid, p_enrollment_id);
    if _w is null or (_w->>'opens_on') is not null then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    select p.* into _p
      from quiz_picture p
     where p.id = p_picture_id and p.assessment_id = p_assessment_id and p.status = 'ready'
       and p.course_id = (_in->>'course_id')::uuid
       and exists (select 1 from quiz_question q
                    where q.assessment_id = p.assessment_id and (q.body->>'picture') = p.id::text collate "C");
    if not found then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    return jsonb_build_object(
        'ok', true, 'bucket', public._quiz_picture_bucket(), 'picture_id', _p.id, 'assessment_id', _p.assessment_id,
        'description', _p.description, 'mime', _p.mime, 'bytes', _p.bytes,
        'path', public._quiz_picture_path(_p.course_id, _p.assessment_id, _p.id, _p.mime));
end;
$function$;

-- == 7. The bucket and who may touch its files ==
-- Made by a row, as 2026111706 made handout-files; it lives in the project's region (Canada).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('quiz-pictures', 'quiz-pictures', false, 2097152, array['image/webp', 'image/jpeg'])
on conflict (id) do nothing;

drop policy if exists fv_quiz_pictures_read on storage.objects;
create policy fv_quiz_pictures_read on storage.objects
    for select to authenticated
    using (bucket_id = 'quiz-pictures' and fv_private.quiz_picture_read_allowed(name));

drop policy if exists fv_quiz_pictures_upload on storage.objects;
create policy fv_quiz_pictures_upload on storage.objects
    for insert to authenticated
    with check (bucket_id = 'quiz-pictures' and fv_private.quiz_picture_upload_allowed(name));

drop policy if exists fv_quiz_pictures_teachers_only on storage.objects;
create policy fv_quiz_pictures_teachers_only on storage.objects
    as restrictive for all to public
    using (bucket_id is distinct from 'quiz-pictures' or current_user = 'authenticated')
    with check (bucket_id is distinct from 'quiz-pictures' or current_user = 'authenticated');

drop policy if exists fv_quiz_pictures_fence on storage.objects;
create policy fv_quiz_pictures_fence on storage.objects
    as restrictive for all to authenticated
    using (bucket_id is distinct from 'quiz-pictures' or fv_private.quiz_picture_read_allowed(name))
    with check (bucket_id is distinct from 'quiz-pictures' or fv_private.quiz_picture_upload_allowed(name));

-- == 8. Who can run what ==
do $grants$
declare
    _f text;
begin
    foreach _f in array array[
        'public._quiz_picture_bucket()', 'public._quiz_picture_max_bytes()', 'public._quiz_picture_path(uuid,uuid,uuid,text)',
        'fv_private.quiz_picture_path_parts(text)', 'public._quiz_picture_object(text)', 'public._quiz_picture_description(text)',
        'public._quiz_picture_json(uuid)', 'public._quiz_picture_sweep(uuid)', 'public._quiz_picture_removed()',
        'public._quiz_picture_unlinked()', 'fv_private.quiz_picture_upload_allowed(text)', 'fv_private.quiz_picture_read_allowed(text)',
        'public.start_quiz_picture_upload(uuid,uuid,text,text,integer,uuid)', 'public.finish_quiz_picture_upload(uuid,uuid)',
        'public.set_quiz_picture_description(uuid,text,uuid)', 'public.list_quiz_pictures(uuid)',
        'student_submit.quiz_picture(text,uuid,uuid,uuid,text)']
    loop
        execute format('revoke all on function %s from public, anon, authenticated, service_role', to_regprocedure(_f));
    end loop;
    -- The two the policies call, and the teacher's four: signed-in teachers.
    foreach _f in array array[
        'fv_private.quiz_picture_upload_allowed(text)', 'fv_private.quiz_picture_read_allowed(text)',
        'public.start_quiz_picture_upload(uuid,uuid,text,text,integer,uuid)', 'public.finish_quiz_picture_upload(uuid,uuid)',
        'public.set_quiz_picture_description(uuid,text,uuid)', 'public.list_quiz_pictures(uuid)']
    loop
        execute format('grant execute on function %s to authenticated', to_regprocedure(_f));
    end loop;
    -- The student's: the edge function, and its login (2026112402) where it exists, as it was given the others.
    execute 'grant execute on function student_submit.quiz_picture(text, uuid, uuid, uuid, text) to service_role';
    if exists (select 1 from pg_roles where rolname = 'fv_student_submit') then
        execute 'revoke all on function student_submit.quiz_picture(text, uuid, uuid, uuid, text) from fv_student_submit';
        execute 'grant execute on function student_submit.quiz_picture(text, uuid, uuid, uuid, text) to fv_student_submit';
    end if;
end
$grants$;

-- == Everything is as the header says ==
do $final$
declare
    _f    record;
    _md5  text;
    _n    int;
    _left text;
    _b    record;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN after
            ('public._quiz_picture_bucket()', '1cbb96831723870e73d8a40832a2cd74'),
            ('public._quiz_picture_max_bytes()', '4ddda914ff9adcfbf76477e207cc7dc7'),
            ('public._quiz_picture_path(uuid,uuid,uuid,text)', 'beedb8f04c87569ba6ce38491332da12'),
            ('fv_private.quiz_picture_path_parts(text)', 'dc9509168224d870893822041877bae5'),
            ('public._quiz_picture_object(text)', 'a5ce20ae0f89494c76291e5302de6c35'),
            ('public._quiz_picture_description(text)', '03214d0b4ef6750db83f3169b18ddebb'),
            ('public._quiz_picture_json(uuid)', 'fe9cc0c811e7428ad429e3d6bf863a56'),
            ('public._quiz_picture_sweep(uuid)', '1ec12d3f29a1a20aee87e4b23c78beb1'),
            ('public._quiz_picture_removed()', '753430c306d8a145ff4e5df697ed2642'),
            ('public._quiz_picture_unlinked()', 'f7e677d141e1b93a0273aeec38d6710c'),
            ('fv_private.quiz_picture_upload_allowed(text)', 'ee258b56699ae3b19d0c93d233d7d283'),
            ('fv_private.quiz_picture_read_allowed(text)', 'dc57584437c2c38897154b93d8dc7db4'),
            ('public.start_quiz_picture_upload(uuid,uuid,text,text,integer,uuid)', '40c40a958de8826cbc3d1d2e4a245eff'),
            ('public.finish_quiz_picture_upload(uuid,uuid)', '9ed0f4d2dff942ce43e4b84e3b6060e9'),
            ('public.set_quiz_picture_description(uuid,text,uuid)', 'e230bc5df2b04a64876d573d1835b238'),
            ('public.list_quiz_pictures(uuid)', '506b00d5f466cfdf2ce876fc010e9cb8'),
            ('student_submit.quiz_picture(text,uuid,uuid,uuid,text)', '08685ffe3dec6e7c8ad3e5c71859e61f')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.becomes then
            raise exception '% is not as this migration should leave it (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.becomes;
        end if;
    end loop;
    select b.public, b.file_size_limit, b.allowed_mime_types into _b from storage.buckets b where b.id = 'quiz-pictures';
    if not found or _b.public is distinct from false or _b.file_size_limit is distinct from 2097152
       or _b.allowed_mime_types is distinct from array['image/webp', 'image/jpeg'] then
        raise exception 'the bucket quiz-pictures is not private, 2097152 bytes, image/webp and image/jpeg. Nothing was changed.';
    end if;
    select count(*) into _n from pg_policy p
     where p.polrelid = 'storage.objects'::regclass
       and (p.polname, p.polcmd, p.polpermissive,
            coalesce(pg_get_expr(p.polqual, p.polrelid), ''), coalesce(pg_get_expr(p.polwithcheck, p.polrelid), '')) in (
            ('fv_quiz_pictures_read', 'r', true,
             '((bucket_id = ''quiz-pictures''::text) AND fv_private.quiz_picture_read_allowed(name))', ''),
            ('fv_quiz_pictures_upload', 'a', true,
             '', '((bucket_id = ''quiz-pictures''::text) AND fv_private.quiz_picture_upload_allowed(name))'),
            ('fv_quiz_pictures_teachers_only', '*', false,
             '((bucket_id IS DISTINCT FROM ''quiz-pictures''::text) OR (CURRENT_USER = ''authenticated''::name))',
             '((bucket_id IS DISTINCT FROM ''quiz-pictures''::text) OR (CURRENT_USER = ''authenticated''::name))'),
            ('fv_quiz_pictures_fence', '*', false,
             '((bucket_id IS DISTINCT FROM ''quiz-pictures''::text) OR fv_private.quiz_picture_read_allowed(name))',
             '((bucket_id IS DISTINCT FROM ''quiz-pictures''::text) OR fv_private.quiz_picture_upload_allowed(name))'));
    if _n <> 4 then
        raise exception 'the four policies for quiz-pictures are not all there as written (found %). Nothing was changed.', _n;
    end if;
    if (select count(*) from pg_policy p where p.polrelid = 'storage.objects'::regclass) <> 23 then
        raise exception 'storage.objects does not have the twenty-three policies it should (the nineteen and these four). Nothing was changed.';
    end if;
    if not (select relrowsecurity from pg_class where oid = 'public.quiz_picture'::regclass)
       or exists (select 1 from information_schema.role_table_grants g
                   where g.table_schema = 'public' and g.table_name = 'quiz_picture'
                     and g.grantee in ('PUBLIC', 'anon', 'authenticated', 'service_role')) then
        raise exception 'quiz_picture has row security off or a grant. Nothing was changed.';
    end if;
    select string_agg(p.oid::regprocedure::text, ', ') into _left
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'student_submit', 'fv_private')
       and p.proname ~ 'quiz_picture'
       and (has_function_privilege('anon', p.oid, 'execute')
            or (n.nspname = 'student_submit' and has_function_privilege('authenticated', p.oid, 'execute'))
            or (p.proname ~ '^_' and has_function_privilege('authenticated', p.oid, 'execute')));
    if _left is not null then
        raise exception 'a visitor, or a teacher where only the edge function may, can run: %. Nothing was changed.', _left;
    end if;
    select string_agg(n.nspname || '.' || p.proname, ', ') into _left
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'student_submit', 'fv_private') and p.prosecdef
       and p.proname ~ 'quiz_picture'
       and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) s where s ~ '^search_path=(.*, )?pg_temp$');
    if _left is not null then
        raise exception 'SECURITY DEFINER without pg_temp last in its search_path: %. Nothing was changed.', _left;
    end if;
    if (select count(*) from pg_trigger t where not t.tgisinternal
          and ((t.tgrelid = 'public.quiz_picture'::regclass and t.tgname = 'quiz_picture_removed')
            or (t.tgrelid = 'public.quiz_question'::regclass and t.tgname = 'quiz_question_picture' and t.tgdeferrable and t.tginitdeferred))) <> 2 then
        raise exception 'the two triggers are not there as written. Nothing was changed.';
    end if;
end
$final$;

commit;
