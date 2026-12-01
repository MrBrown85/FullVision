-- 2026120101_audio.sql: recordings, part 1 of 3: where a recording is kept, and the rules its rows keep.
-- NOT APPLIED. Apply only on Colin's OK, then 2026120102_audio_routes.sql and 2026120104_audio_teacher.sql straight after it.
--
-- == Why ==
-- docs/plans/audio-submissions-plan.md (Colin, Nov 30 - Dec 1 2026): students record or upload a recording in
-- named parts, alone or as a group, and send it as their work; the teacher plays it in the grader and pins
-- comments to a moment. This file makes the storage and the tables; 2026120102 makes the functions the
-- student-submit edge function calls, and 2026120104 the teacher's app's calls (2026120103 is the teams file,
-- which does not depend on these). Nothing here is reached by anyone until those files are applied, the edge
-- function deployed and the app released with its build flag on.
--
-- == What it adds ==
--   1. Six settings on public.assessment, kept with the piece's Student Work answers (all default to off):
--        takes_recording        boolean, default false. A student may send a recording for the piece.
--        recording_minutes      whole minutes, 1 to 600, or null (no length asked for).
--        recording_minutes_per  'all' (the whole recording) or 'each' (each student's share), default 'all'.
--        takes_link             boolean, default false. A student may send a link (to a recording kept elsewhere).
--        self_groups            'no', 'yes' or 'ok' (students may group themselves; 'ok' asks the teacher), default 'no'.
--        self_group_max         2 to 99 students in a group students make, or null (no limit).
--      self_groups and self_group_max are defined exactly as 2026120103_teams.sql defines them, and each file adds
--      them only if missing, so the two apply in either order.
--   2. The bucket student-audio: private, 100 MB a file, audio types only (WebM, Ogg, MP4 and M4A, MP3, WAV, AAC,
--      FLAC). A restrictive policy closes it to every role but a signed-in teacher; a teacher may read only a
--      part that is in a recording sent in a class of theirs (fv_private.audio_read_allowed), and may write
--      nothing. A student's page reaches it only through the student-submit edge function's service key, after
--      the functions in 2026120102 have said which file.
--   3. Five tables, row security on, no grant to any API role, reached only through functions:
--        recording_part        one part of a recording, kept by the student who recorded it: its name (30
--                              characters), place in the order, length (at most 3 hours), the kept ranges (keep),
--                              at most 400 peaks 0 to 100, who speaks in it, its type, its size, uploading or ready,
--                              its file's name (<class>/<piece>/<student>/<part>), and removed_at (deleted by the
--                              student while a sent recording still names it: hidden, kept until that goes).
--        submission_recording  the recording as sent, on a submission: each part's name, length, kept ranges and
--                              speakers as they were at Send, the total length, the students' transcript if they
--                              sent one, who pressed Send, late or not.
--        recording_comments    the teacher's comments at a moment (at most 300), each with an optional criterion.
--        recording_transcript  a transcript the teacher made on their own computer, for the teacher only.
--        submission_link       a link a student sent as their work (https only, 2,000 characters).
--      Who pressed Send (sent_by) is set to null when that student is deleted: a recording or link on a partner's
--      work stays with that work, with the teacher's comments.
--      A part going, by any path (deleted by the student, an upload not finished in two hours, its piece, student
--      or class deleted, Keep Photos Until's 365-day rule), queues its file in submission_file_removal (bucket
--      student-audio), which the edge function's removal worker empties as it does for pages. A sent recording
--      going (Unsend, the teacher's Delete, the student's Replace of the work) deletes the parts the student had
--      already deleted and nothing else: every other part stays the student's.
--   4. Helpers the tables' checks and the functions use: public._rec_keep_ok, _rec_peaks_ok, _rec_transcript_ok,
--      _rec_kept_ms; the triggers public._recording_part_removed and _submission_recording_removed; and
--      fv_private.audio_read_allowed for the bucket's policy.
--
-- == What it changes that exists ==
--   student_submit.write_log         write_log_kind_check gains 'recording' (the student's part writes' limit).
--   public._work_drop_expired        also deletes a part still uploading after two hours.
--   public._photo_keep_class         Keep Photos Until (a class not opened for 365 days): its parts go with its pages.
--   public._work_class_full          a class's bytes count its recordings' stored parts (5 GB for photos and audio together);
--                                    a part still uploading is held to its student's limits instead (2026120102).
--   public.photo_lifecycle_nightly   the nightly run also visits every class that has a part.
--   public._assessment_work_json     a piece's Student Work answers (list_course_submissions, set_assessment_student_work)
--                                    also say its six recording settings.
-- Each function is patched by exact edits, only if it is exactly as live has it (migrations/baseline).
--
-- == What it does to existing rows ==
-- Nothing. Every piece gets the six settings at their defaults (off), which is how every piece behaves today;
-- the new tables start empty; write_log's check is rebuilt over its rows (kept a day; every kind it holds is
-- still allowed); no file is touched.
--
-- == What applying it accepts ==
-- Nothing changes for anyone until 2026120102 and 04 are applied, the edge function deployed and the app released with
-- the recordings flag on. After that, students' recordings are kept in this project's storage, in Canada, as
-- their photos are; a part stays until its student deletes it (or, once sent, until the sent recording goes),
-- or its piece, student or class goes, or the class is not opened for 365 days.
--
-- == What it depends on ==
-- 2026113001 (submission_original); the functions it calls or patches, each as live has them (the guard checks
-- their md5s); storage.buckets and storage.objects as Supabase makes them. It does not depend on collation,
-- locale, time zone, search path or the applying role: each function pins its own search path, text patterns
-- run under collate "C", names are compared byte for byte, grants are set explicitly, and the file has no
-- backslash and no non-ASCII character. One exception, in 2026120102's guard: student_submit._listed takes the
-- type assessment, so its name resolves through the search path; each file sets its own (public, pg_temp), and
-- the fingerprints file names it public.assessment.
--
-- == Locks ==
-- One order, taken first and held to commit, for a moment: share row exclusive on course (the new tables' keys
-- point at it) and enrollment, access exclusive on assessment (its six columns), share row exclusive on submission,
-- access exclusive on storage.objects (its three new policies; a file being read or sent waits), access exclusive
-- on write_log. Anything in flight is waited for up to five seconds; past that the file stops with "lock timeout"
-- and nothing applied: run it again. One transaction.
--
-- == How to apply ==
-- Only on Colin's OK. Tested on a throwaway PostgreSQL 17, ICU en-US and C (local-test/README.md, "Recordings").
--   0. local-test/audio-live-fingerprints.sql, read-only. Expected: no rows.
--   1. local-test/audio-live-precheck.sql, read-only. Expected: only the count rows.
--   2. This whole file as one migration named audio.
--   3. 2026120102_audio_routes.sql as one migration named audio_routes.
--   4. 2026120104_audio_teacher.sql as one migration named audio_teacher.
--   5. local-test/audio-live-postcheck.sql. Every row ok.
--   6. docs/schema.generated.sql and migrations/baseline/ refreshed from live, then types/database.d.ts.
-- Undo: local-test/audio-undo.sql. PART 0 alone is the stop that deletes nothing.
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

lock table public.course in share row exclusive mode;
lock table public.enrollment in share row exclusive mode;
lock table public.assessment in access exclusive mode;
lock table public.submission in share row exclusive mode;
lock table storage.objects in access exclusive mode;
lock table student_submit.write_log in access exclusive mode;

do $guard$
declare
    _f   record;
    _md5 text;
    _me  oid := (select oid from pg_roles where rolname = current_user);
    _n   int;
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    if to_regclass('public.submission_original') is null then
        raise exception 'public.submission_original is not there (2026113001 first). Nothing was changed.';
    end if;
    if (select relowner from pg_class where oid = to_regclass('public.submission')) is distinct from _me
       or (select relowner from pg_class where oid = to_regclass('public.assessment')) is distinct from _me
       or (select relowner from pg_class where oid = to_regclass('student_submit.write_log')) is distinct from _me then
        raise exception 'Run this as the owner of public.submission, public.assessment and student_submit.write_log (% is not). Nothing was changed.', current_user;
    end if;
    -- What the new code calls, as live has it.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relied
            ('public.fv_owns_course(uuid)', 'e3afeca06043a6e907e6f4ae777c85da'),
            ('public._work_hold()', 'e0479f5f0ab703fd3cd77f677ec34eb2'),
            ('public._work_class_max_bytes()', '3c5df6fb4a11ae55005ec87362fdf95e'),
            ('public._work_class_max_pages()', 'b8ccccd702ef8a8260bd7cf54bc9982a'),
            ('public._work_max_bytes()', '1384cb1ea953d11cea982d60d87e5421'),
            ('public._photo_log(uuid,text,integer,jsonb)', '53859922b32f0e4f2da95052edc130e2')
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
            ('public._work_drop_expired(uuid)', '0cc9377e8d263f9ce991a04e0d970266', '659e74fa25d56fbbb1f154e23a1e5e5e'),
            ('public._photo_keep_class(uuid,timestamp with time zone)', '08b8b08fa78b80de514b4358cecab1fd', 'e853e9783617262a5c501d0c65369b81'),
            ('public._work_class_full(uuid,jsonb)', '5ba6a4c79d6862b3b9543be420bca532', 'dd7995cc01d7b0655483e9c0d05ec035'),
            ('public.photo_lifecycle_nightly()', '02e987d7a5a8759031be114b90465854', '9d10506d4bfe6b73f412f59b497a6ee1'),
            ('public._assessment_work_json(uuid)', 'e281660216f4186fe3f374eeacaf2fe6', '7d6c4ec11842c13d6d1c2da74f2e868b')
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
            ('public._rec_keep_ok(jsonb,integer)', '1d9eaeb330b119f84e90956baf9efee0'),
            ('public._rec_peaks_ok(jsonb)', 'b9d72f497f527a8532bc8b4a4a83a449'),
            ('public._rec_transcript_ok(jsonb)', '93e2f65771ffb15a61db1b9d27cd106a'),
            ('public._rec_kept_ms(jsonb)', 'b0d090f901ddbced6ba7823308c40888'),
            ('public._recording_part_removed()', 'ccb924bbe5e9b6d8d9fe2217cc1edb36'),
            ('public._submission_recording_removed()', '45e45cb40151404fd40c8f5776830117'),
            ('fv_private.audio_read_allowed(text)', '044bc0dd7907b077abc46371f3a938ca')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> 'absent' and _md5 <> _f.becomes then
            raise exception '% already exists and is not as this file leaves it (found %). Nothing was changed.', _f.fn, _md5;
        end if;
    end loop;
    if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where (n.nspname, p.proname) in (('public', '_rec_keep_ok'), ('public', '_rec_peaks_ok'),
                          ('public', '_rec_transcript_ok'), ('public', '_rec_kept_ms'), ('public', '_recording_part_removed'),
                          ('public', '_submission_recording_removed'), ('fv_private', 'audio_read_allowed'))
                  and p.oid not in (select coalesce(to_regprocedure(s)::oid, 0) from unnest(array[
                      'public._rec_keep_ok(jsonb,integer)', 'public._rec_peaks_ok(jsonb)', 'public._rec_transcript_ok(jsonb)',
                      'public._rec_kept_ms(jsonb)', 'public._recording_part_removed()', 'public._submission_recording_removed()',
                      'fv_private.audio_read_allowed(text)']) s)) then
        raise exception 'a function with one of this file''s names and other arguments is there. Nothing was changed.';
    end if;
    -- The tables: all absent, or all this file's (their columns, by name and type, in order).
    select count(*) into _n from unnest(array['public.recording_part', 'public.submission_recording', 'public.recording_comments',
                                              'public.recording_transcript', 'public.submission_link']) t
     where to_regclass(t) is not null;
    if _n not in (0, 5) then
        raise exception 'some of this file''s five tables are there and some are not. Nothing was changed.';
    end if;
    if _n = 5 and (select string_agg(c.relname || ': ' || a.attname || ' ' || format_type(a.atttypid, a.atttypmod), ', '
                                     order by c.relname collate "C", a.attnum)
                     from pg_attribute a join pg_class c on c.oid = a.attrelid
                    where c.oid in (select to_regclass(t) from unnest(array['public.recording_part', 'public.submission_recording',
                                    'public.recording_comments', 'public.recording_transcript', 'public.submission_link']) t)
                      and a.attnum > 0 and not a.attisdropped)
       is distinct from
       -- FINGERPRINTS-BEGIN columns
       'recording_comments: submission_id uuid, recording_comments: comments jsonb, recording_comments: rev integer, recording_comments: updated_at timestamp with time zone, recording_part: id uuid, recording_part: course_id uuid, recording_part: assessment_id uuid, recording_part: enrollment_id uuid, recording_part: position integer, recording_part: name text, recording_part: ms integer, recording_part: keep jsonb, recording_part: peaks jsonb, recording_part: speakers uuid[], recording_part: mime text, recording_part: declared_bytes bigint, recording_part: bytes bigint, recording_part: sha256 text, recording_part: status text, recording_part: path text, recording_part: request_id uuid, recording_part: removed_at timestamp with time zone, recording_part: created_at timestamp with time zone, recording_part: updated_at timestamp with time zone, recording_part: ready_at timestamp with time zone, recording_transcript: submission_id uuid, recording_transcript: transcript jsonb, recording_transcript: updated_at timestamp with time zone, submission_link: submission_id uuid, submission_link: course_id uuid, submission_link: url text, submission_link: sent_by uuid, submission_link: request_id uuid, submission_link: added_at timestamp with time zone, submission_recording: submission_id uuid, submission_recording: course_id uuid, submission_recording: parts jsonb, submission_recording: ms bigint, submission_recording: transcript jsonb, submission_recording: sent_by uuid, submission_recording: request_id uuid, submission_recording: is_late boolean, submission_recording: sent_at timestamp with time zone'
       -- FINGERPRINTS-END
    then
        raise exception 'this file''s tables are there and are not as it makes them. Nothing was changed.';
    end if;
    -- The six settings: each absent, or as this file makes it (2026120103_teams.sql adds self_groups and
    -- self_group_max the same way; whichever runs first adds them).
    if exists (select 1 from pg_attribute a
                where a.attrelid = 'public.assessment'::regclass and not a.attisdropped
                  and (a.attname, format_type(a.atttypid, a.atttypmod), a.attnotnull) not in
                      (('takes_recording', 'boolean', true), ('recording_minutes', 'integer', false),
                       ('recording_minutes_per', 'text', true), ('takes_link', 'boolean', true),
                       ('self_groups', 'text', true), ('self_group_max', 'integer', false))
                  and a.attname in ('takes_recording', 'recording_minutes', 'recording_minutes_per', 'takes_link',
                                    'self_groups', 'self_group_max')) then
        raise exception 'a recording setting on public.assessment is there and is not as this file makes it. Nothing was changed.';
    end if;
    -- The bucket: absent, or exactly as this file makes it.
    if exists (select 1 from storage.buckets b where b.id = 'student-audio'
                and (b.public or b.file_size_limit is distinct from 104857600
                     or b.allowed_mime_types is distinct from array['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/x-m4a', 'audio/mpeg',
                                                                    'audio/wav', 'audio/x-wav', 'audio/wave', 'audio/aac', 'audio/flac', 'audio/x-flac'])) then
        raise exception 'a bucket named student-audio is there and is not private, 100 MB, audio only. Nothing was changed.';
    end if;
    if exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                and policyname not in ('fv_student_audio_teachers_only', 'fv_student_audio_fence', 'fv_student_audio_read')
                and (coalesce(qual, '') like '%student-audio%' or coalesce(with_check, '') like '%student-audio%')) then
        raise exception 'another policy on storage.objects names student-audio. Nothing was changed.';
    end if;
    if coalesce((select pg_get_constraintdef(oid) from pg_constraint
                  where conrelid = 'student_submit.write_log'::regclass and conname = 'write_log_kind_check'), 'absent')
       not in ('CHECK ((kind = ANY (ARRAY[''reflect''::text, ''seen''::text, ''finish''::text, ''answer''::text, ''bulletin''::text, ''quiz''::text, ''writing''::text])))',
               'CHECK ((kind = ANY (ARRAY[''reflect''::text, ''seen''::text, ''finish''::text, ''answer''::text, ''bulletin''::text, ''quiz''::text, ''writing''::text, ''recording''::text])))') then
        raise exception 'student_submit.write_log_kind_check is not the one 2026112702 left. Nothing was changed.';
    end if;
end
$guard$;

-- == 1. write_log counts the student's part writes ==
do $kind$
begin
    if not exists (select 1 from pg_constraint where conrelid = 'student_submit.write_log'::regclass
                    and conname = 'write_log_kind_check' and pg_get_constraintdef(oid) like '%''recording''%') then
        alter table student_submit.write_log
            drop constraint write_log_kind_check,
            add constraint write_log_kind_check
                check (kind = any (array['reflect'::text, 'seen'::text, 'finish'::text, 'answer'::text, 'bulletin'::text, 'quiz'::text, 'writing'::text, 'recording'::text]));
    end if;
end
$kind$;

-- == 2. The piece's six settings ==
-- self_groups and self_group_max are defined exactly as 2026120103_teams.sql defines them: whichever file runs first
-- adds them, the other finds them.
alter table public.assessment add column if not exists takes_recording boolean not null default false;
alter table public.assessment add column if not exists recording_minutes integer;
alter table public.assessment add column if not exists recording_minutes_per text not null default 'all';
alter table public.assessment add column if not exists takes_link boolean not null default false;
alter table public.assessment add column if not exists self_groups text not null default 'no';
alter table public.assessment add column if not exists self_group_max integer;
do $settings$
begin
    if not exists (select 1 from pg_constraint where conrelid = 'public.assessment'::regclass and conname = 'assessment_recording_minutes_check') then
        alter table public.assessment add constraint assessment_recording_minutes_check
            check (recording_minutes is null or recording_minutes between 1 and 600);
    end if;
    if not exists (select 1 from pg_constraint where conrelid = 'public.assessment'::regclass and conname = 'assessment_recording_minutes_per_check') then
        alter table public.assessment add constraint assessment_recording_minutes_per_check
            check (recording_minutes_per in ('all', 'each'));
    end if;
    if not exists (select 1 from pg_constraint where conrelid = 'public.assessment'::regclass and conname = 'assessment_self_groups_check') then
        alter table public.assessment add constraint assessment_self_groups_check check (self_groups in ('no', 'yes', 'ok'));
    end if;
    if not exists (select 1 from pg_constraint where conrelid = 'public.assessment'::regclass and conname = 'assessment_self_group_max_check') then
        alter table public.assessment add constraint assessment_self_group_max_check
            check (self_group_max is null or self_group_max between 2 and 99);
    end if;
end
$settings$;

-- == 3. The rules the tables keep ==
create or replace function public._rec_keep_ok(p_keep jsonb, p_ms integer)
 returns boolean
 language plpgsql
 immutable
 set search_path to 'pg_catalog', 'pg_temp'
as $function$
-- A part's kept ranges (2026120101): 1 to 100 pairs [start, end] of whole milliseconds, each start before its
-- end, in order, none overlapping, inside 0 to the part's length. Editing a part changes only these.
declare
    _x    jsonb;
    _a    bigint;
    _b    bigint;
    _prev bigint := 0;
begin
    if p_keep is null or p_ms is null or jsonb_typeof(p_keep) <> 'array' or jsonb_array_length(p_keep) not between 1 and 100 then
        return false;
    end if;
    for _x in select x from jsonb_array_elements(p_keep) x loop
        if jsonb_typeof(_x) <> 'array' or jsonb_array_length(_x) <> 2
           or jsonb_typeof(_x->0) <> 'number' or jsonb_typeof(_x->1) <> 'number'
           or (_x->>0) collate "C" !~ '^[0-9]{1,9}$' or (_x->>1) collate "C" !~ '^[0-9]{1,9}$' then
            return false;
        end if;
        _a := (_x->>0)::bigint;
        _b := (_x->>1)::bigint;
        if _a < _prev or _b <= _a or _b > p_ms then
            return false;
        end if;
        _prev := _b;
    end loop;
    return true;
end;
$function$;

create or replace function public._rec_kept_ms(p_keep jsonb)
 returns bigint
 language sql
 immutable
 set search_path to 'pg_catalog', 'pg_temp'
as $function$
    -- The kept length of a part: the sum of its kept ranges (checked by _rec_keep_ok before it is stored).
    select coalesce(sum((x->>1)::bigint - (x->>0)::bigint), 0)::bigint from jsonb_array_elements(p_keep) x;
$function$;

create or replace function public._rec_peaks_ok(p_peaks jsonb)
 returns boolean
 language sql
 immutable
 set search_path to 'pg_catalog', 'pg_temp'
as $function$
    -- A part's waveform (2026120101): at most 400 numbers, each 0 to 100.
    select jsonb_typeof(p_peaks) = 'array' and jsonb_array_length(p_peaks) <= 400
       and not exists (select 1 from jsonb_array_elements(p_peaks) x
                        where jsonb_typeof(x) <> 'number' or (x::text)::numeric < 0 or (x::text)::numeric > 100);
$function$;

create or replace function public._rec_transcript_ok(p_t jsonb)
 returns boolean
 language plpgsql
 immutable
 set search_path to 'pg_catalog', 'pg_temp'
as $function$
-- A transcript (2026120101), the students' or the teacher's: {lang, lines: [{at, part, text}]}, made on a device.
-- lang 1 to 20 characters; at most 5,000 lines, each at a whole millisecond of the recording (0 to 180 hours),
-- naming its part (1 to 40 characters) and 1 to 2,000 characters of text; 110,000 bytes in all.
declare
    _l jsonb;
begin
    if p_t is null or jsonb_typeof(p_t) <> 'object' or octet_length(p_t::text) > 110000
       or exists (select 1 from jsonb_object_keys(p_t) k where k not in ('lang', 'lines'))
       or jsonb_typeof(p_t->'lang') is distinct from 'string' or char_length(p_t->>'lang') not between 1 and 20
       or jsonb_typeof(p_t->'lines') is distinct from 'array' or jsonb_array_length(p_t->'lines') > 5000 then
        return false;
    end if;
    for _l in select x from jsonb_array_elements(p_t->'lines') x loop
        if jsonb_typeof(_l) <> 'object'
           or exists (select 1 from jsonb_object_keys(_l) k where k not in ('at', 'part', 'text'))
           or jsonb_typeof(_l->'at') is distinct from 'number' or (_l->>'at') collate "C" !~ '^[0-9]{1,9}$'
           or (_l->>'at')::bigint > 648000000
           or jsonb_typeof(_l->'part') is distinct from 'string' or char_length(_l->>'part') not between 1 and 40
           or jsonb_typeof(_l->'text') is distinct from 'string' or char_length(_l->>'text') not between 1 and 2000 then
            return false;
        end if;
    end loop;
    return true;
end;
$function$;

revoke all on function public._rec_keep_ok(jsonb, integer), public._rec_kept_ms(jsonb), public._rec_peaks_ok(jsonb),
    public._rec_transcript_ok(jsonb) from public, anon, authenticated, service_role;

-- == 4. Where a recording is kept: its own private bucket ==
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('student-audio', 'student-audio', false, 104857600,
        array['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/x-m4a', 'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/wave',
              'audio/aac', 'audio/flac', 'audio/x-flac'])
on conflict (id) do nothing;

-- == 5. The tables ==
create table if not exists public.recording_part (
    id             uuid primary key,
    course_id      uuid not null references public.course (id) on delete cascade,
    assessment_id  uuid not null,
    enrollment_id  uuid not null,
    position       integer not null check (position between 1 and 100000),
    name           text check (name is null or (char_length(name) between 1 and 30 and name = btrim(name)
                                                and name collate "C" !~ '[[:cntrl:]]')),
    ms             integer not null check (ms between 1 and 10800000),
    keep           jsonb not null,
    peaks          jsonb not null default '[]'::jsonb,
    speakers       uuid[] not null,
    mime           text not null check (mime in ('audio/webm', 'audio/ogg', 'audio/mp4', 'audio/x-m4a', 'audio/mpeg', 'audio/wav',
                                                 'audio/x-wav', 'audio/wave', 'audio/aac', 'audio/flac', 'audio/x-flac')),
    declared_bytes bigint not null check (declared_bytes between 1 and 104857600),
    bytes          bigint check (bytes between 1 and 104857600),
    sha256         text check (sha256 ~ '^[0-9a-f]{64}$'),
    status         text not null check (status in ('uploading', 'ready')),
    path           text not null unique,
    request_id     uuid not null,
    removed_at     timestamptz,
    created_at     timestamptz not null default now(),
    updated_at     timestamptz not null default now(),
    ready_at       timestamptz,
    constraint recording_part_assessment_fkey foreign key (assessment_id, course_id)
        references public.assessment (id, course_id) on delete cascade,
    constraint recording_part_enrollment_fkey foreign key (enrollment_id, course_id)
        references public.enrollment (id, course_id) on delete cascade,
    constraint recording_part_keep check (public._rec_keep_ok(keep, ms)),
    constraint recording_part_peaks check (public._rec_peaks_ok(peaks)),
    constraint recording_part_speakers check (cardinality(speakers) between 1 and 60 and array_position(speakers, null) is null),
    constraint recording_part_ready check ((status = 'ready') = (bytes is not null and ready_at is not null)),
    constraint recording_part_removed_ready check (removed_at is null or status = 'ready'),
    constraint recording_part_path_shape check (path = course_id::text || '/' || assessment_id::text || '/' || enrollment_id::text || '/' || id::text),
    constraint recording_part_request unique (enrollment_id, request_id)
);
create index if not exists recording_part_piece on public.recording_part (assessment_id, enrollment_id);
create index if not exists recording_part_course on public.recording_part (course_id);
alter table public.recording_part enable row level security;
revoke all on table public.recording_part from public, anon, authenticated, service_role;
comment on table public.recording_part is
    'One part of a student''s recording (2026120101), kept by the student who recorded it; its file is in the bucket student-audio. Reached only through student_submit''s functions and the teacher''s recording functions.';

create table if not exists public.submission_recording (
    submission_id uuid primary key references public.submission (id) on delete cascade,
    course_id     uuid not null references public.course (id) on delete cascade,
    parts         jsonb not null,
    ms            bigint not null check (ms between 1 and 648000000),
    transcript    jsonb,
    sent_by       uuid references public.enrollment (id) on delete set null,
    request_id    uuid not null,
    is_late       boolean not null default false,
    sent_at       timestamptz not null default now(),
    constraint submission_recording_parts check (jsonb_typeof(parts) = 'array' and jsonb_array_length(parts) between 1 and 60
                                                 and octet_length(parts::text) <= 200000),
    constraint submission_recording_transcript check (transcript is null or public._rec_transcript_ok(transcript))
);
create index if not exists submission_recording_course on public.submission_recording (course_id);
create index if not exists submission_recording_sent_by on public.submission_recording (sent_by);
create index if not exists submission_recording_request on public.submission_recording (request_id);
alter table public.submission_recording enable row level security;
revoke all on table public.submission_recording from public, anon, authenticated, service_role;
comment on table public.submission_recording is
    'A recording as it was sent (2026120101): each part''s name, length, kept ranges and speakers at Send, and the students'' transcript if they sent one. sent_by is null once the student who pressed Send is deleted; the recording stays with the work it is on (often a partner''s).';

create table if not exists public.recording_comments (
    submission_id uuid primary key references public.submission_recording (submission_id) on delete cascade,
    comments      jsonb not null default '[]'::jsonb,
    rev           integer not null default 0 check (rev >= 0),
    updated_at    timestamptz not null default now(),
    constraint recording_comments_list check (jsonb_typeof(comments) = 'array' and jsonb_array_length(comments) <= 300
                                              and octet_length(comments::text) <= 1000000)
);
alter table public.recording_comments enable row level security;
revoke all on table public.recording_comments from public, anon, authenticated, service_role;
comment on table public.recording_comments is
    'The teacher''s comments at a moment of a sent recording (2026120101). The student reads them once the piece is returned to them.';

create table if not exists public.recording_transcript (
    submission_id uuid primary key references public.submission_recording (submission_id) on delete cascade,
    transcript    jsonb not null check (public._rec_transcript_ok(transcript)),
    updated_at    timestamptz not null default now()
);
alter table public.recording_transcript enable row level security;
revoke all on table public.recording_transcript from public, anon, authenticated, service_role;
comment on table public.recording_transcript is
    'A transcript the teacher made on their own computer (2026120101), for the teacher only; never shown to a student.';

create table if not exists public.submission_link (
    submission_id uuid primary key references public.submission (id) on delete cascade,
    course_id     uuid not null references public.course (id) on delete cascade,
    url           text not null check (char_length(url) between 12 and 2000 and url collate "C" ~ '^https://[!-~]+$'),
    sent_by       uuid references public.enrollment (id) on delete set null,
    request_id    uuid not null,
    added_at      timestamptz not null default now()
);
create index if not exists submission_link_course on public.submission_link (course_id);
create index if not exists submission_link_sent_by on public.submission_link (sent_by);
alter table public.submission_link enable row level security;
revoke all on table public.submission_link from public, anon, authenticated, service_role;
comment on table public.submission_link is
    'A link a student sent as their work (2026120101): https only, printable characters only. sent_by is null once that student is deleted; the link stays with the work it is on.';

-- == 6. A part going queues its file; a sent recording going lets go of the parts the student deleted ==
create or replace function public._recording_part_removed()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
-- A part going, by any path (deleted, expired, its piece, student or class deleted, Keep Photos Until): its file
-- is queued for deletion, as a page is. The queue deletes it again once its upload link has died, so an upload
-- that lands late goes too.
begin
    insert into submission_file_removal (bucket, path, course_id, reason, link_dies_at)
    values ('student-audio', old.path, old.course_id,
            coalesce(nullif(current_setting('fv.work_removal_reason', true), ''), 'row_deleted'),
            old.created_at + _work_hold() + interval '2 hours 10 minutes')
    on conflict (bucket, path) do update
        set done = false, removed_at = null, tries = 0, last_try_at = null, reason = excluded.reason,
            queued_at = now(), link_dies_at = greatest(submission_file_removal.link_dies_at, excluded.link_dies_at);
    return null;
end;
$function$;

create or replace function public._submission_recording_removed()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
-- A sent recording going (Unsend, the teacher's Delete, Replace, its class going): the parts its students
-- deleted while it was in, and that no other sent recording names, go now (their trigger queues the files).
begin
    delete from recording_part p
     where p.removed_at is not null
       and old.parts @> jsonb_build_array(jsonb_build_object('id', p.id::text))
       and not exists (select 1 from submission_recording r
                        where r.submission_id <> old.submission_id
                          and r.parts @> jsonb_build_array(jsonb_build_object('id', p.id::text)));
    return null;
end;
$function$;
revoke all on function public._recording_part_removed(), public._submission_recording_removed() from public, anon, authenticated, service_role;

do $triggers$
begin
    if not exists (select 1 from pg_trigger where tgrelid = 'public.recording_part'::regclass and tgname = 'recording_part_removed') then
        create trigger recording_part_removed after delete on public.recording_part
            for each row execute function public._recording_part_removed();
    end if;
    if not exists (select 1 from pg_trigger where tgrelid = 'public.submission_recording'::regclass and tgname = 'submission_recording_removed') then
        create trigger submission_recording_removed after delete on public.submission_recording
            for each row execute function public._submission_recording_removed();
    end if;
end
$triggers$;

-- == 7. Who may read the bucket: a signed-in teacher, a part sent in a class of theirs ==
create or replace function fv_private.audio_read_allowed(p_name text)
 returns boolean
 language sql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
    select (select auth.uid()) is not null
       and exists (select 1 from recording_part p
                    where p.path = p_name and p.status = 'ready' and fv_owns_course(p.course_id)
                      and exists (select 1 from submission_recording r
                                   where r.course_id = p.course_id
                                     and r.parts @> jsonb_build_array(jsonb_build_object('id', p.id::text))));
$function$;
revoke all on function fv_private.audio_read_allowed(text) from public, anon, authenticated, service_role;
grant execute on function fv_private.audio_read_allowed(text) to authenticated, service_role;

do $fence$
begin
    if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                    and policyname = 'fv_student_audio_teachers_only') then
        -- Restrictive, for every role: a visitor or a student's page can neither list, read nor write a file here.
        create policy fv_student_audio_teachers_only on storage.objects as restrictive for all to public
            using (bucket_id is distinct from 'student-audio' or current_user = 'authenticated')
            with check (bucket_id is distinct from 'student-audio' or current_user = 'authenticated');
    end if;
    if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                    and policyname = 'fv_student_audio_fence') then
        -- A signed-in teacher reads only a part sent in a class of theirs, and writes nothing here.
        create policy fv_student_audio_fence on storage.objects as restrictive for all to authenticated
            using (bucket_id is distinct from 'student-audio' or fv_private.audio_read_allowed(name))
            with check (bucket_id is distinct from 'student-audio');
    end if;
    if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                    and policyname = 'fv_student_audio_read') then
        create policy fv_student_audio_read on storage.objects as permissive for select to authenticated
            using (bucket_id = 'student-audio' and fv_private.audio_read_allowed(name));
    end if;
end
$fence$;

-- == 8. Five existing functions, each patched by exact edits from the body the guard checked ==
do $patch$
declare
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
  _fn   text;
  _def  text;
  _hits int;
  i     int;
begin
  for _fn in select distinct _edits[k][1] from generate_subscripts(_edits, 1) k loop
    _def := pg_get_functiondef(_fn::regprocedure);
    if md5(_def) = (select v.becomes from (values
        -- FINGERPRINTS-BEGIN patched
        ('public._work_drop_expired(uuid)', '659e74fa25d56fbbb1f154e23a1e5e5e'),
        ('public._photo_keep_class(uuid,timestamp with time zone)', 'e853e9783617262a5c501d0c65369b81'),
        ('public._work_class_full(uuid,jsonb)', 'dd7995cc01d7b0655483e9c0d05ec035'),
        ('public.photo_lifecycle_nightly()', '9d10506d4bfe6b73f412f59b497a6ee1'),
        ('public._assessment_work_json(uuid)', '7d6c4ec11842c13d6d1c2da74f2e868b')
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

-- == 9. Everything came out as written ==
do $lastcheck$
declare
    _f record;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN check
            ('public._rec_keep_ok(jsonb,integer)', '1d9eaeb330b119f84e90956baf9efee0'),
            ('public._rec_peaks_ok(jsonb)', 'b9d72f497f527a8532bc8b4a4a83a449'),
            ('public._rec_transcript_ok(jsonb)', '93e2f65771ffb15a61db1b9d27cd106a'),
            ('public._rec_kept_ms(jsonb)', 'b0d090f901ddbced6ba7823308c40888'),
            ('public._recording_part_removed()', 'ccb924bbe5e9b6d8d9fe2217cc1edb36'),
            ('public._submission_recording_removed()', '45e45cb40151404fd40c8f5776830117'),
            ('fv_private.audio_read_allowed(text)', '044bc0dd7907b077abc46371f3a938ca'),
            ('public._work_drop_expired(uuid)', '659e74fa25d56fbbb1f154e23a1e5e5e'),
            ('public._photo_keep_class(uuid,timestamp with time zone)', 'e853e9783617262a5c501d0c65369b81'),
            ('public._work_class_full(uuid,jsonb)', 'dd7995cc01d7b0655483e9c0d05ec035'),
            ('public.photo_lifecycle_nightly()', '9d10506d4bfe6b73f412f59b497a6ee1'),
            ('public._assessment_work_json(uuid)', '7d6c4ec11842c13d6d1c2da74f2e868b')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        if coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent') <> _f.becomes then
            raise exception '% did not come out as written. Nothing was changed.', _f.fn;
        end if;
        if has_function_privilege('anon', to_regprocedure(_f.fn), 'execute')
           or (_f.fn = any (array['public._rec_keep_ok(jsonb,integer)', 'public._rec_peaks_ok(jsonb)', 'public._rec_transcript_ok(jsonb)',
                                  'public._rec_kept_ms(jsonb)', 'public._recording_part_removed()', 'public._submission_recording_removed()'])
               and (has_function_privilege('authenticated', to_regprocedure(_f.fn), 'execute')
                    or has_function_privilege('service_role', to_regprocedure(_f.fn), 'execute'))) then
            raise exception '% can be called by a role that should not. Nothing was changed.', _f.fn;
        end if;
    end loop;
    if (select string_agg(c.relname || ': ' || a.attname || ' ' || format_type(a.atttypid, a.atttypmod), ', '
                          order by c.relname collate "C", a.attnum)
          from pg_attribute a join pg_class c on c.oid = a.attrelid
         where c.oid in ('public.recording_part'::regclass, 'public.submission_recording'::regclass,
                         'public.recording_comments'::regclass, 'public.recording_transcript'::regclass,
                         'public.submission_link'::regclass)
           and a.attnum > 0 and not a.attisdropped)
       is distinct from
       -- FINGERPRINTS-BEGIN columns
       'recording_comments: submission_id uuid, recording_comments: comments jsonb, recording_comments: rev integer, recording_comments: updated_at timestamp with time zone, recording_part: id uuid, recording_part: course_id uuid, recording_part: assessment_id uuid, recording_part: enrollment_id uuid, recording_part: position integer, recording_part: name text, recording_part: ms integer, recording_part: keep jsonb, recording_part: peaks jsonb, recording_part: speakers uuid[], recording_part: mime text, recording_part: declared_bytes bigint, recording_part: bytes bigint, recording_part: sha256 text, recording_part: status text, recording_part: path text, recording_part: request_id uuid, recording_part: removed_at timestamp with time zone, recording_part: created_at timestamp with time zone, recording_part: updated_at timestamp with time zone, recording_part: ready_at timestamp with time zone, recording_transcript: submission_id uuid, recording_transcript: transcript jsonb, recording_transcript: updated_at timestamp with time zone, submission_link: submission_id uuid, submission_link: course_id uuid, submission_link: url text, submission_link: sent_by uuid, submission_link: request_id uuid, submission_link: added_at timestamp with time zone, submission_recording: submission_id uuid, submission_recording: course_id uuid, submission_recording: parts jsonb, submission_recording: ms bigint, submission_recording: transcript jsonb, submission_recording: sent_by uuid, submission_recording: request_id uuid, submission_recording: is_late boolean, submission_recording: sent_at timestamp with time zone'
       -- FINGERPRINTS-END
    then
        raise exception 'the tables did not come out as written. Nothing was changed.';
    end if;
    if exists (select 1 from unnest(array['public.recording_part', 'public.submission_recording', 'public.recording_comments',
                                          'public.recording_transcript', 'public.submission_link']) t
                where not (select relrowsecurity from pg_class where oid = t::regclass)
                   or has_table_privilege('authenticated', t, 'select') or has_table_privilege('anon', t, 'select')
                   or has_table_privilege('authenticated', t, 'insert') or has_table_privilege('anon', t, 'insert'))
       or not exists (select 1 from pg_trigger where tgrelid = 'public.recording_part'::regclass and tgname = 'recording_part_removed')
       or not exists (select 1 from pg_trigger where tgrelid = 'public.submission_recording'::regclass and tgname = 'submission_recording_removed')
       or not exists (select 1 from storage.buckets b where b.id = 'student-audio' and not b.public and b.file_size_limit = 104857600)
       or (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects'
            and policyname in ('fv_student_audio_teachers_only', 'fv_student_audio_fence', 'fv_student_audio_read')) <> 3
       or (select pg_get_constraintdef(oid) from pg_constraint
            where conrelid = 'student_submit.write_log'::regclass and conname = 'write_log_kind_check') not like '%''recording''%'
       or (select count(*) from pg_attribute a where a.attrelid = 'public.assessment'::regclass and not a.attisdropped
            and a.attname in ('takes_recording', 'recording_minutes', 'recording_minutes_per', 'takes_link', 'self_groups', 'self_group_max')) <> 6 then
        raise exception 'the tables, their triggers, the bucket, its policies, write_log''s check or the six settings did not come out as written. Nothing was changed.';
    end if;
end
$lastcheck$;

commit;
