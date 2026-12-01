-- 2026120108_recording_takes.sql: a take is saved to the server as it is recorded (the safety copy).
-- NOT APPLIED. Apply only on Colin's OK, after 2026120107_nightly_jobs_commit.sql: the nightly procedure this file
-- patches is the one that file leaves (no SET clause), and its guard checks for exactly that.
--
-- == Why ==
-- Colin, Nov 30 and Dec 1 2026 (docs/plans/audio-submissions-plan.md, "A take is saved to the server as it is
-- recorded"): while a student records, the device sends what it has every 10 seconds, a piece of under 64 KB, so a
-- dropped app, an idle or midnight sign-out, or a shared iPad never loses the take. When the student opens the piece
-- again with no take on the device, the page fetches the student's own pieces back and shows Recording Stopped.
-- Keeping the part is unchanged (the whole take is uploaded as a part, through rec-part-start); the safety copy is
-- then deleted. The server never joins, decodes or checks a piece: it is opaque bytes.
--
-- == What it adds ==
--   1. The bucket student-takes: private, 256 KB a file, application/octet-stream only (a type no browser renders),
--      closed to every role by a restrictive policy (fv_student_takes_closed): no teacher, visitor or student
--      session reads, lists or writes it. Only the student-submit edge function's service key reaches it, after the
--      functions below have named the file. A second bucket because student-audio takes audio types only.
--   2. public.recording_take: a student's unfinished take of one piece. One per student per piece (unique). Its id
--      is the device's (made when the recording began), its audio type, when it began and when names were last
--      given, the device its newest piece came from (a SHA-256 of that device's random id, never the id), what landed (sizes: piece n's bytes at sizes[n + 1], 0 where none)
--      and each piece's length as the device said it (piece_ms, the same way); at most 1,100 pieces. A row is a take
--      not yet finished: it is deleted when the take ends, so it needs no state. Row security on, no grant to any API
--      role, reached only through functions. A piece's file is <class>/<piece>/<student>/<take>/<n>, n from 0 to
--      1099, minted only here.
--   3. The routes' functions (student-submit only: service_role, and fv_student_submit where it exists):
--        student_submit.rec_take_start   rec-take-start   a new take, and the names for its first 60 pieces
--        student_submit.rec_take_links   rec-take-links   names for the next pieces (60 at a time), what of them landed,
--                                                         and each piece's length as the device says it
--        student_submit.rec_take_list    rec-take-list    the student's unfinished takes, and whether one is going on
--                                                         another device (elsewhere: its newest piece came from
--                                                         ANOTHER device in the last 60 seconds; the same device
--                                                         reopening always gets its take back, Colin, Dec 1 2026)
--        student_submit.rec_take_read    rec-take-read    the names of the pieces that landed, 200 at a time
--        student_submit.rec_take_drop    rec-take-drop    the take deleted (Start Over, Cancel, kept as a part)
--      Helpers no role may call: public._take_prefix, _take_landed, _take_last_at, _take_expire,
--      _recording_take_removed, _recording_take_left; student_submit._take_json, _take_paths, _take_hour_bytes.
--   4. Triggers: recording_take_removed (a take going, by any path, queues every piece's file in
--      submission_file_removal, which the edge function's removal worker empties, again after the newest upload link
--      has died); recording_take_left on enrollment (the student leaves the class: withdrawn_at set) and on course
--      (the class goes to the trash: deleted_at set), each deleting the takes at once.
--
-- == The rules, held here ==
--   Only the enrollment that recorded a take reads, lists, adds to or deletes it: every function takes the take by
--   (id, enrollment_id) after the device's session is checked for that enrollment. No group member, no teacher
--   function, no storage policy reaches a take.
--   A take begins only where a part could (rec_part_start's rules: Send Work on, the piece takes a recording and is
--   open, the card not locked, the recording not sent: student_submit._rec_ctx and _rec_locked). A take that began
--   keeps taking pieces until it ends, even if the piece closes meanwhile; whether the part can then be sent is the
--   send rules' to decide.
--   One unfinished take per student per piece. A second start for the same piece is refused: elsewhere when the
--   take had a piece (or began) in the last 60 seconds on another device, else take_exists with its id; the
--   device replaces it only by naming that id (p_replace_take), never by accident. Starting the same take id again
--   (the device after a sign-in, carrying its unsent pieces) answers the same take, unless that take's pieces are
--   still queued for deletion (it was replaced or deleted): then gone, so the old pieces' removal can never take new
--   ones under the same names. A device carrying a take never replaces another (the live half sends no replace_take
--   then): the newer take on the other device wins.
--   Pieces: numbered 0 to 1099 (10 seconds each: 3 hours), at most 256 KB each (the bucket's limit). Names are given
--   at most 60 at a time and again when a link may have run out; an upload never overwrites a piece that landed.
--   What landed is read from storage's own table, never from what a device says; the device says only each piece's
--   length (at most 15 seconds), for the time a recovery shows; a piece whose length has not arrived counts as 10.
--   Each device has its own random id, made once and kept on it (never a fingerprint); the edge function gives the
--   database only its SHA-256. The take keeps the device its newest piece came from: another device is told the take
--   is going on elsewhere for 60 seconds after a piece; the same device reopening always gets its take back.
--   Limits: start and links count as the student's recording writes (600 an hour a card, with the part writes). A
--   take's bytes count against the student's own hourly upload of 1 GB (with their parts started that hour: pieces
--   landed in the hour, and each name given in the last two hours and not yet used counted at 256 KB), never
--   against the class's 5 GB room for photos and audio.
--   A take is kept 30 days from its last piece (or its start, or the last names given, whichever is latest), then
--   deleted by the nightly run; Start This Part Over, Cancel and keeping the part delete it at once (rec-take-drop);
--   deleting the piece, the student or the class (to the trash, or for good), the student leaving the class, and
--   Keep Photos Until's 365-day rule all delete it. Each way, its files go through the removal queue.
--
-- == What it changes that exists ==
--   public._work_drop_expired       also deletes takes with nothing for 30 days (_take_expire).
--   public._photo_keep_class        the 365-day rule deletes a class's takes with its parts.
--   public.photo_lifecycle_nightly  the nightly run also visits every class that has a take.
-- Each is patched by exact edits, only if it is exactly as live has it (migrations/baseline).
--
-- == What it does to existing rows ==
-- Nothing. The table starts empty; no row and no file is touched.
--
-- == What applying it accepts ==
-- Nothing changes for anyone until the edge function is deployed and an app with the recordings flag on is released.
-- After that, a recording in progress is kept in this project's storage, in Canada, for up to 30 days from its last
-- piece, readable only by the student who recorded it, through their own sign-in.
--
-- == What it depends on ==
-- 2026120101 and 2026120102 (recording_part and the rec_* helpers), the functions it calls or patches as live has
-- them (the guard checks their md5s), storage.buckets and storage.objects as Supabase makes them. Not collation,
-- locale, time zone, search path or the applying role: each function pins its search path, names are compared under
-- collate "C", grants are explicit, and the file has no backslash and no non-ASCII character.
--
-- == Locks ==
-- Taken first, in this order, held to commit for a moment: share row exclusive on course, enrollment and assessment
-- (the new table's keys point at them; two triggers go on the first two), access exclusive on storage.objects (its
-- new policy). Anything in flight is waited for up to five seconds; past that the file stops with "lock timeout" and
-- nothing applied: run it again. One transaction.
--
-- == How to apply ==
-- Only on Colin's OK. Tested on a throwaway PostgreSQL 17, ICU en-US and C (local-test/sections/2026-12-01-takes.md).
--   0. local-test/takes-live-fingerprints.sql, read-only. Expected: no rows.
--   1. This whole file as one migration named recording_takes.
--   2. local-test/takes-live-postcheck.sql. Every row ok.
--   3. docs/schema.generated.sql and migrations/baseline/ refreshed from live, then types/database.d.ts.
-- Undo: local-test/takes-undo.sql. PART 0 alone is the stop that deletes nothing.
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

lock table public.course in share row exclusive mode;
lock table public.enrollment in share row exclusive mode;
lock table public.assessment in share row exclusive mode;
lock table storage.objects in access exclusive mode;

do $guard$
declare
    _f   record;
    _md5 text;
    _me  oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    if to_regclass('public.recording_part') is null or to_regprocedure('student_submit._rec_ctx(text,uuid,uuid,boolean)') is null then
        raise exception '2026120101 and 2026120102 first. Nothing was changed.';
    end if;
    if (select relowner from pg_class where oid = to_regclass('public.enrollment')) is distinct from _me
       or (select relowner from pg_class where oid = to_regclass('public.course')) is distinct from _me
       or not has_schema_privilege('student_submit', 'create') then
        raise exception 'Run this as the owner of public.course, public.enrollment and the student_submit schema (% is not). Nothing was changed.', current_user;
    end if;
    -- What the new code calls, as live has it.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relied
            ('student_submit._send_session(text,uuid)', 'c39242f54850eeeada19945ac8123644'),
            ('student_submit._session_class(text,uuid)', '1ae94981ff32f804d12079a24bd7b41a'),
            ('student_submit._rec_ctx(text,uuid,uuid,boolean)', '323fad058910c01e936cd4b5ddb7a063'),
            ('student_submit._rec_members(uuid,uuid)', '905b57388936d3aa8c1113c70840ae2b'),
            ('student_submit._rec_locked(uuid,uuid[])', 'cfd81264c5e903136536bc52e4832794'),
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
            ('public._work_drop_expired(uuid)', '659e74fa25d56fbbb1f154e23a1e5e5e', '6bcb1445bfd4c7d2ece79572aa23f9b0'),
            ('public._photo_keep_class(uuid,timestamp with time zone)', 'e853e9783617262a5c501d0c65369b81', '35af498b2f15304d9a0c9328a27644d0'),
            ('public.photo_lifecycle_nightly()', '76aa51008badb967db9eec0ae138d570', '18251ff27e181b468803616208e46931')
            -- FINGERPRINTS-END
        ) as v(fn, before, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.before and _md5 <> _f.becomes then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.before;
        end if;
    end loop;
    -- New: absent, or as this file leaves them. (Those that take the table's type are checked once it is there.)
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN new
            ('public._take_prefix(public.recording_take)', '99f46c1952f76e805db172c6d65ee6c7'),
            ('public._take_landed(public.recording_take)', '61e5603cbf5e3a6d4f508fabf1464740'),
            ('public._take_last_at(public.recording_take)', '1d8fc83343dce2378df526b83e2f84cc'),
            ('public._take_expire(uuid)', 'eaf68a631105c19c58f59fc9e40c2714'),
            ('public._recording_take_removed()', '4dc3f3d52877a001cee13d8aa14e0475'),
            ('public._recording_take_left()', '956900604668bcb7d6d297709b569ac3'),
            ('student_submit._take_json(public.recording_take,text)', 'a15c4d251d61ba25aacad0f9a7051cbf'),
            ('student_submit._take_paths(public.recording_take,integer,integer)', '5d3432c8dcdd522f62c2634ceddb3d33'),
            ('student_submit._take_hour_bytes(uuid)', '6f46562acac23bf76b6b9aa2385ce50e'),
            ('student_submit.rec_take_start(text,uuid,uuid,text,uuid,uuid,text,text)', 'd75e3db8e2dbbf4e575bf2d28933e25c'),
            ('student_submit.rec_take_links(text,uuid,uuid,integer,integer,jsonb,text,text)', '013650da65f77d4d93ed441713d44de3'),
            ('student_submit.rec_take_list(text,uuid,uuid,text,text)', 'e1b5762bc51a1ad2579320cdd5af4176'),
            ('student_submit.rec_take_read(text,uuid,uuid,integer,text,text)', 'b6772bb0c34cfbf145ecb9a67595620a'),
            ('student_submit.rec_take_drop(text,uuid,uuid,text)', 'd1cd4c885b93395f2229c32dda869cec')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> 'absent' and _md5 <> _f.becomes then
            raise exception '% already exists and is not as this file leaves it (found %). Nothing was changed.', _f.fn, _md5;
        end if;
    end loop;
    if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where ((n.nspname = 'student_submit' and (left(p.proname, 9) = 'rec_take_' or left(p.proname, 6) = '_take_'))
                       or (n.nspname = 'public' and (left(p.proname, 6) = '_take_' or p.proname in ('_recording_take_removed', '_recording_take_left'))))
                  and p.oid not in (select coalesce(to_regprocedure(v.fn)::oid, 0) from (values
                      -- FINGERPRINTS-BEGIN names
                      ('public._take_prefix(public.recording_take)'),
                      ('public._take_landed(public.recording_take)'),
                      ('public._take_last_at(public.recording_take)'),
                      ('public._take_expire(uuid)'),
                      ('public._recording_take_removed()'),
                      ('public._recording_take_left()'),
                      ('student_submit._take_json(public.recording_take,text)'),
                      ('student_submit._take_paths(public.recording_take,integer,integer)'),
                      ('student_submit._take_hour_bytes(uuid)'),
                      ('student_submit.rec_take_start(text,uuid,uuid,text,uuid,uuid,text,text)'),
                      ('student_submit.rec_take_links(text,uuid,uuid,integer,integer,jsonb,text,text)'),
                      ('student_submit.rec_take_list(text,uuid,uuid,text,text)'),
                      ('student_submit.rec_take_read(text,uuid,uuid,integer,text,text)'),
                      ('student_submit.rec_take_drop(text,uuid,uuid,text)')
                      -- FINGERPRINTS-END
                  ) as v(fn))) then
        raise exception 'a function with one of this file''s names and other arguments is there. Nothing was changed.';
    end if;
    -- The table: absent, or as this file makes it (its columns, by name and type, in order).
    if to_regclass('public.recording_take') is not null
       and (select string_agg(a.attname || ' ' || format_type(a.atttypid, a.atttypmod), ', ' order by a.attnum)
              from pg_attribute a where a.attrelid = to_regclass('public.recording_take') and a.attnum > 0 and not a.attisdropped)
           is distinct from
           -- FINGERPRINTS-BEGIN columns
           'id uuid, course_id uuid, assessment_id uuid, enrollment_id uuid, mime text, links_to integer, sizes integer[], piece_ms integer[], device_hash text, started_at timestamp with time zone, links_at timestamp with time zone, last_piece_at timestamp with time zone'
           -- FINGERPRINTS-END
    then
        raise exception 'public.recording_take is there and is not as this file makes it. Nothing was changed.';
    end if;
    -- The bucket: absent, or exactly as this file makes it.
    if exists (select 1 from storage.buckets b where b.id = 'student-takes'
                and (b.public or b.file_size_limit is distinct from 262144
                     or b.allowed_mime_types is distinct from array['application/octet-stream'])) then
        raise exception 'a bucket named student-takes is there and is not private, 256 KB, application/octet-stream only. Nothing was changed.';
    end if;
    if exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                and policyname <> 'fv_student_takes_closed'
                and (coalesce(qual, '') like '%student-takes%' or coalesce(with_check, '') like '%student-takes%')) then
        raise exception 'another policy on storage.objects names student-takes. Nothing was changed.';
    end if;
    if exists (select 1 from pg_trigger
                where tgname in ('recording_take_left', 'recording_take_removed')
                  and tgrelid not in (select to_regclass(t) from unnest(array['public.enrollment', 'public.course', 'public.recording_take']) t
                                       where to_regclass(t) is not null)) then
        raise exception 'a trigger with one of this file''s names is on another table. Nothing was changed.';
    end if;
end
$guard$;

-- == 1. Where a take's pieces are kept: their own private bucket ==
-- application/octet-stream only: a piece is opaque bytes, and a browser given one downloads it rather than plays or
-- shows it. 256 KB a piece (the device sends under 64 KB).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('student-takes', 'student-takes', false, 262144, array['application/octet-stream'])
on conflict (id) do nothing;

do $policy$
begin
    if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                    and policyname = 'fv_student_takes_closed') then
        -- Restrictive, for every role: no teacher, visitor or student session can list, read or write a piece. The
        -- edge function's service key is not held to row security; it reaches a piece only by a name the database
        -- gave it.
        create policy fv_student_takes_closed on storage.objects as restrictive for all to public
            using (bucket_id is distinct from 'student-takes')
            with check (bucket_id is distinct from 'student-takes');
    end if;
end
$policy$;

-- == 2. The table ==
create table if not exists public.recording_take (
    id            uuid primary key,
    course_id     uuid not null references public.course (id) on delete cascade,
    assessment_id uuid not null,
    enrollment_id uuid not null,
    mime          text not null check (mime in ('audio/webm', 'audio/ogg', 'audio/mp4', 'audio/x-m4a', 'audio/mpeg', 'audio/wav',
                                                'audio/x-wav', 'audio/wave', 'audio/aac', 'audio/flac', 'audio/x-flac')),
    links_to      integer not null default 0 check (links_to between 0 and 1100),
    sizes         integer[] not null default '{}',
    piece_ms      integer[] not null default '{}',
    device_hash   text check (device_hash is null or device_hash collate "C" ~ '^[0-9a-f]{64}$'),
    started_at    timestamptz not null default now(),
    links_at      timestamptz not null default now(),
    last_piece_at timestamptz,
    constraint recording_take_assessment_fkey foreign key (assessment_id, course_id)
        references public.assessment (id, course_id) on delete cascade,
    constraint recording_take_enrollment_fkey foreign key (enrollment_id, course_id)
        references public.enrollment (id, course_id) on delete cascade,
    constraint recording_take_sizes check (cardinality(sizes) <= 1100 and array_position(sizes, null) is null
                                           and 0 <= all (sizes) and 262144 >= all (sizes)),
    constraint recording_take_piece_ms check (cardinality(piece_ms) <= 1100 and array_position(piece_ms, null) is null
                                              and 0 <= all (piece_ms) and 15000 >= all (piece_ms)),
    constraint recording_take_one unique (assessment_id, enrollment_id)
);
create index if not exists recording_take_course on public.recording_take (course_id);
alter table public.recording_take enable row level security;
revoke all on table public.recording_take from public, anon, authenticated, service_role;
comment on table public.recording_take is
    'A student''s unfinished take of one piece (2026120108), saved as it is recorded: its pieces are in the bucket student-takes. Read only by the enrollment that recorded it, through student_submit''s rec_take functions; never by a teacher or a group member.';

-- == 3. Helpers ==
create or replace function public._take_prefix(p_take public.recording_take)
 returns text
 language sql
 immutable
 set search_path to 'pg_catalog', 'pg_temp'
as $function$
    -- Where a take's pieces are (2026120108): <class>/<piece>/<student>/<take>/, each piece then its number.
    select p_take.course_id::text || '/' || p_take.assessment_id::text || '/' || p_take.enrollment_id::text || '/'
           || p_take.id::text || '/';
$function$;

create or replace function public._take_landed(p_take public.recording_take)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
-- What has landed of a take (2026120108), read from storage's own table, never from what a device says: each
-- piece's bytes by its number (sizes[n + 1], 0 where none), how many, the unbroken run from piece 0, their bytes,
-- and when the newest landed. '/' and then '0' are next to each other under collate "C": every name under the take's
-- folder, and no other.
declare
    _pre   text := public._take_prefix(p_take);
    _sizes int[] := '{}';
    _r     record;
    _n     int := 0;
    _bytes bigint := 0;
    _last  timestamptz;
    _run   int;
begin
    for _r in
        select s.seq, s.bytes, s.created_at
          from (select case when substr(o.name, char_length(_pre) + 1) collate "C" ~ '^(0|[1-9][0-9]{0,3})$'
                            then substr(o.name, char_length(_pre) + 1)::int end as seq,
                       case when (o.metadata->>'size') collate "C" ~ '^[0-9]{1,12}$'
                            then least((o.metadata->>'size')::bigint, 262144)::int else 0 end as bytes,
                       o.created_at
                  from storage.objects o
                 where o.bucket_id = 'student-takes'
                   and o.name >= _pre collate "C" and o.name < (left(_pre, -1) || '0') collate "C"
                   and o.archived_at is null and not o.is_delete_marker) s
         where s.seq < 1100
         order by s.seq
    loop
        while cardinality(_sizes) < _r.seq loop
            _sizes := _sizes || 0;
        end loop;
        _sizes := _sizes || greatest(_r.bytes, 1);
        _n := _n + 1;
        _bytes := _bytes + _r.bytes;
        _last := greatest(_last, _r.created_at);
    end loop;
    _run := coalesce(array_position(_sizes, 0) - 1, cardinality(_sizes));
    return jsonb_build_object('sizes', to_jsonb(_sizes), 'count', _n, 'run', _run, 'bytes', _bytes, 'last_at', _last);
end;
$function$;

create or replace function public._take_last_at(p_take public.recording_take)
 returns timestamptz
 language sql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
    -- A take's last sign of life (2026120108): its start or its newest piece. Asking for names is not one, so a device
    -- that keeps asking for links and sends nothing never keeps a take past its 30 days.
    select greatest(p_take.started_at,
                    (select max(o.created_at) from storage.objects o
                      where o.bucket_id = 'student-takes'
                        and o.name >= public._take_prefix(p_take) collate "C"
                        and o.name < (left(public._take_prefix(p_take), -1) || '0') collate "C"
                        and o.archived_at is null and not o.is_delete_marker));
$function$;

create or replace function public._take_expire(p_course_id uuid)
 returns integer
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
-- A class's takes with no sign of life for 30 days go (2026120108); their trigger queues the pieces. Called by
-- _work_drop_expired, under the class's lock and with the removal reason it set.
declare
    _n int;
begin
    with gone as (delete from recording_take t
                   where t.course_id = p_course_id and t.started_at < now() - interval '30 days'
                     and public._take_last_at(t) < now() - interval '30 days'
               returning 1)
    select count(*) into _n from gone;
    return _n;
end;
$function$;

-- == 4. A take going queues its pieces; leaving the class or the class going deletes the takes ==
create or replace function public._recording_take_removed()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
-- A take going, by any path (dropped, replaced, expired, its piece, student or class going, the 365-day rule):
-- every piece a name was given for is queued for deletion, as a page is. The queue deletes them again once the newest
-- upload link has died (two hours, and ten minutes to spare), so a piece that lands late goes too.
begin
    insert into submission_file_removal (bucket, path, course_id, reason, link_dies_at)
    select 'student-takes', public._take_prefix(old) || g::text, old.course_id,
           coalesce(nullif(current_setting('fv.work_removal_reason', true), ''), 'row_deleted'),
           old.links_at + interval '2 hours 10 minutes'
      from generate_series(0, greatest(old.links_to, cardinality(old.sizes)) - 1) g
    on conflict (bucket, path) do update
        set done = false, removed_at = null, tries = 0, last_try_at = null, reason = excluded.reason,
            queued_at = now(), link_dies_at = greatest(submission_file_removal.link_dies_at, excluded.link_dies_at);
    return null;
end;
$function$;

create or replace function public._recording_take_left()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
-- The student left the class (withdrawn), or the class went to the trash: their takes go at once (2026120108).
-- It runs after the class's sync cursor trigger (by name), so the class's lock is held first, as every write to the
-- class's work takes it.
declare
    _was text := current_setting('fv.work_removal_reason', true);
begin
    if tg_table_name = 'enrollment' then
        perform set_config('fv.work_removal_reason', 'left_class', true);
        delete from recording_take where enrollment_id = new.id;
    else
        perform set_config('fv.work_removal_reason', 'class_deleted', true);
        delete from recording_take where course_id = new.id;
    end if;
    perform set_config('fv.work_removal_reason', coalesce(_was, ''), true);
    return null;
end;
$function$;

do $triggers$
begin
    if not exists (select 1 from pg_trigger where tgrelid = to_regclass('public.recording_take') and tgname = 'recording_take_removed') then
        create trigger recording_take_removed after delete on public.recording_take
            for each row execute function public._recording_take_removed();
    end if;
    if not exists (select 1 from pg_trigger where tgrelid = to_regclass('public.enrollment') and tgname = 'recording_take_left') then
        create trigger recording_take_left after update of withdrawn_at on public.enrollment
            for each row when (old.withdrawn_at is null and new.withdrawn_at is not null)
            execute function public._recording_take_left();
    end if;
    if not exists (select 1 from pg_trigger where tgrelid = to_regclass('public.course') and tgname = 'recording_take_left') then
        create trigger recording_take_left after update of deleted_at on public.course
            for each row when (old.deleted_at is null and new.deleted_at is not null)
            execute function public._recording_take_left();
    end if;
end
$triggers$;

-- == 5. The routes' helpers ==
create or replace function student_submit._take_json(p_take public.recording_take, p_device text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- A take as the student's page reads it (2026120108). pieces is the unbroken run from piece 0 (all a recovery can
-- join) and ms its length: each piece's length as the device said it (rec_take_links), or 10 seconds, the device's
-- interval, for a piece whose length never reached here (the last one, sent as a page closed). last_at is when the
-- newest piece landed; elsewhere, its newest piece landed in the last 60 seconds from ANOTHER device than the one
-- asking (p_device, a hash of that device's random id): that device is recording it now, so this one offers neither
-- recovery nor Start Over. The same device reopening (the app dropped) always gets its own take back.
declare
    _l    jsonb := public._take_landed(p_take);
    _run  int := (_l->>'run')::int;
    _last timestamptz := (_l->>'last_at')::timestamptz;
begin
    return jsonb_build_object('take_id', p_take.id, 'assessment_id', p_take.assessment_id, 'mime', p_take.mime,
                              'started_at', p_take.started_at, 'last_at', _last,
                              'pieces', _run, 'landed', (_l->>'count')::int, 'bytes', (_l->>'bytes')::bigint,
                              'ms', (select coalesce(sum(case when coalesce(p_take.piece_ms[g + 1], 0) > 0 then p_take.piece_ms[g + 1]
                                                              else 10000 end), 0)::bigint
                                       from generate_series(0, _run - 1) g),
                              'elsewhere', coalesce(_last > now() - interval '60 seconds', false)
                                           and p_take.device_hash is distinct from p_device);
end;
$function$;

create or replace function student_submit._take_paths(p_take public.recording_take, p_from integer, p_count integer)
 returns jsonb
 language sql
 immutable
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
    -- The names for pieces p_from to p_from + p_count - 1, below 1,100 (2026120108): [{seq, path}] in order. A name
    -- for a piece that already landed is given too: its upload can never overwrite it (the device then learns it
    -- landed, and whether with the same size).
    select coalesce(jsonb_agg(jsonb_build_object('seq', g, 'path', public._take_prefix(p_take) || g::text) order by g), '[]'::jsonb)
      from generate_series(p_from, least(p_from + p_count - 1, 1099)) g;
$function$;

create or replace function student_submit._take_hour_bytes(p_enrollment_id uuid)
 returns bigint
 language sql
 stable security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
    -- What a student has uploaded, or may still upload, in the hour (2026120108), against their own 1 GB: their
    -- takes' pieces landed in the hour, each name given in the last two hours (an upload link lives two) and not yet
    -- used at the most a piece may be, and the parts they started in the hour at their declared size. Never the class.
    select coalesce(sum(x.b), 0)::bigint from (
        select (select coalesce(sum(case when (o.metadata->>'size') collate "C" ~ '^[0-9]{1,12}$' then (o.metadata->>'size')::bigint else 262144 end), 0)
                  from storage.objects o
                 where o.bucket_id = 'student-takes'
                   and o.name >= public._take_prefix(t) collate "C" and o.name < (left(public._take_prefix(t), -1) || '0') collate "C"
                   and o.created_at > now() - interval '1 hour') as b
          from recording_take t where t.enrollment_id = p_enrollment_id
        union all
        select 262144::bigint * greatest(0, t.links_to - (public._take_landed(t)->>'count')::int)
          from recording_take t where t.enrollment_id = p_enrollment_id and t.links_at > now() - interval '2 hours 10 minutes'
        union all
        select p.declared_bytes from recording_part p where p.enrollment_id = p_enrollment_id and p.created_at > now() - interval '1 hour'
    ) x;
$function$;

-- == 6. The routes ==
create or replace function student_submit.rec_take_start(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_mime text,
                                                         p_take_id uuid, p_replace_take uuid, p_device text, p_ip_hash text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- A new take of this piece, where a part could be started (rec_part_start's rules). Its id is the device's (made
-- when the recording began), so the same take started again, from this session or a later one of the same student,
-- answers the same take. A take the student already has for the piece is replaced only when the device names it,
-- and never while a piece of it landed, or it began, in the last 60 seconds from another device.
declare
    _in  jsonb;
    _ctx jsonb;
    _t   recording_take%rowtype;
    _old recording_take%rowtype;
    _lim jsonb;
begin
    if p_take_id is null or p_mime is null or p_device is null or p_device collate "C" !~ '^[0-9a-f]{64}$'
       or p_mime not in ('audio/webm', 'audio/ogg', 'audio/mp4', 'audio/x-m4a', 'audio/mpeg', 'audio/wav', 'audio/x-wav',
                         'audio/wave', 'audio/aac', 'audio/flac', 'audio/x-flac') then
        raise exception 'a take is its id, audio type and device' using errcode = '22023';
    end if;
    _in := _send_session(p_session_token, p_enrollment_id);
    if _in ? 'error' then return jsonb_build_object('ok', false, 'error', _in->>'error'); end if;
    -- The piece's row, then the class (in _rec_ctx), the order Work Together's writes and a teacher's save or delete
    -- of the piece take them in. For no key update: it never waits on a key-share lock a row pointing at the piece takes.
    perform 1 from assessment a where a.id = p_assessment_id and a.course_id = (_in->>'course_id')::uuid for no key update;
    _ctx := _rec_ctx(p_session_token, p_enrollment_id, p_assessment_id, true);
    if _ctx ? 'error' then return jsonb_build_object('ok', false, 'error', _ctx->>'error'); end if;
    select * into _t from recording_take where id = p_take_id;
    if found then
        if _t.enrollment_id <> p_enrollment_id or _t.assessment_id <> p_assessment_id or _t.mime <> p_mime then
            return jsonb_build_object('ok', false, 'error', 'not_found');
        end if;
        return jsonb_build_object('ok', true, 'replayed', true, 'take', _take_json(_t, p_device));
    end if;
    -- A take id whose pieces are still queued for deletion (it was replaced, dropped or expired a moment ago) is not
    -- begun again: its old pieces' removal would delete the new ones under the same names. The device is told gone.
    if exists (select 1 from submission_file_removal r
                where r.bucket = 'student-takes' and not r.done
                  and r.path = any (array(select (_ctx->>'course_id') || '/' || p_assessment_id::text || '/' || p_enrollment_id::text
                                                 || '/' || p_take_id::text || '/' || g::text
                                            from generate_series(0, 1099) g))) then
        return jsonb_build_object('ok', false, 'error', 'gone');
    end if;
    if _ctx->>'refusal' is not null then return jsonb_build_object('ok', false, 'error', _ctx->>'refusal'); end if;
    if not (_ctx->>'takes_recording')::boolean then return jsonb_build_object('ok', false, 'error', 'not_taking_work'); end if;
    if not (_ctx->>'open')::boolean then
        return jsonb_build_object('ok', false, 'error', 'work_closed', 'closed_on', _ctx->'closes_on');
    end if;
    if _rec_locked(p_assessment_id, _rec_members(p_assessment_id, p_enrollment_id)) then
        return jsonb_build_object('ok', false, 'error', 'already_sent');
    end if;
    select * into _old from recording_take where assessment_id = p_assessment_id and enrollment_id = p_enrollment_id for update;
    if _old.id is not null then
        if _old.device_hash is distinct from p_device
           and greatest(_old.started_at, (public._take_landed(_old)->>'last_at')::timestamptz) > now() - interval '60 seconds' then
            return jsonb_build_object('ok', false, 'error', 'elsewhere');
        end if;
        if p_replace_take is distinct from _old.id then
            return jsonb_build_object('ok', false, 'error', 'take_exists', 'take_id', _old.id, 'started_at', _old.started_at);
        end if;
    end if;
    _lim := _write_limit((_ctx->>'card_id')::uuid, 'recording', 600);
    if _lim is not null then return _lim; end if;
    if _old.id is not null then
        perform set_config('fv.work_removal_reason', 'replaced', true);
        delete from recording_take where id = _old.id;
        perform set_config('fv.work_removal_reason', '', true);
    end if;
    insert into recording_take (id, course_id, assessment_id, enrollment_id, mime, device_hash)
    values (p_take_id, (_ctx->>'course_id')::uuid, p_assessment_id, p_enrollment_id, p_mime, p_device)
    on conflict (id) do nothing
    returning * into _t;
    if _t.id is null then
        -- The same id taken a moment ago by another student or piece (never two devices' own: each makes its own).
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    return jsonb_build_object('ok', true, 'replayed', false, 'take', _take_json(_t, p_device));
end;
$function$;

create or replace function student_submit.rec_take_links(p_session_token text, p_enrollment_id uuid, p_take_id uuid, p_from integer,
                                                         p_count integer, p_ms jsonb, p_device text, p_ip_hash text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- The student's take: names for pieces p_from to p_from + p_count - 1 (at most 60, below 1,100), what of those
-- landed (from storage's own record, kept on the row), and the length of each piece the device reports (p_ms:
-- [[seq, ms], ...], each at most 15 seconds: the device sends the lengths of the pieces it sent since its last call
-- with its next one). With p_count 0 it asks no names (a repeated upload's check). Every call counts against the
-- student's writes. The device asking is recorded as the one the newest piece came from. links_at moves with every
-- name given, new or given again: it says when the newest upload link dies, for the removal queue. The 30 days
-- count from pieces, never from names (public._take_last_at). A take that began keeps taking pieces though its piece has
-- closed since. Only the take's row is locked: nothing here waits on the piece or the class.
declare
    _in    jsonb;
    _t     recording_take%rowtype;
    _l     jsonb;
    _paths jsonb := '[]'::jsonb;
    _top   int;
    _lim   jsonb;
    _ms    int[];
    _x     jsonb;
begin
    if p_take_id is null or p_from is null or p_from not between 0 and 1100 or p_count is null or p_count not between 0 and 60
       or p_device is null or p_device collate "C" !~ '^[0-9a-f]{64}$'
       or (p_ms is not null and (jsonb_typeof(p_ms) <> 'array' or jsonb_array_length(p_ms) > 120
           or exists (select 1 from jsonb_array_elements(p_ms) x
                       where jsonb_typeof(x) <> 'array' or jsonb_array_length(x) <> 2
                          or jsonb_typeof(x->0) <> 'number' or jsonb_typeof(x->1) <> 'number'
                          or (x->>0) collate "C" !~ '^[0-9]{1,4}$' or (x->>1) collate "C" !~ '^[0-9]{1,5}$'
                          or (x->>0)::int > 1099 or (x->>1)::int not between 1 and 15000))) then
        raise exception 'links are a take, a piece number from 0 to 1100, up to 60 pieces, [piece, ms] pairs and a device' using errcode = '22023';
    end if;
    _in := _send_session(p_session_token, p_enrollment_id);
    if _in ? 'error' then return jsonb_build_object('ok', false, 'error', _in->>'error'); end if;
    if not exists (select 1 from enrollment e where e.id = p_enrollment_id and e.withdrawn_at is null) then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    select * into _t from recording_take where id = p_take_id and enrollment_id = p_enrollment_id for update;
    if _t.id is null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
    _l := public._take_landed(_t);
    -- Every call counts as one of the student's recording writes (600 an hour a card), a call with no names too.
    _lim := _write_limit((_in->>'card_id')::uuid, 'recording', 600);
    if _lim is not null then return _lim; end if;
    if p_count > 0 and p_from < 1100 then
        _paths := _take_paths(_t, p_from, p_count);
        _top := least(p_from + p_count, 1100);
        if _top > _t.links_to and _take_hour_bytes(p_enrollment_id) + 262144::bigint * (_top - _t.links_to) > 1073741824 then
            return jsonb_build_object('ok', false, 'error', 'too_many', 'retry_after_s', 600);
        end if;
    end if;
    _ms := _t.piece_ms;
    for _x in select x from jsonb_array_elements(coalesce(p_ms, '[]'::jsonb)) x loop
        while cardinality(_ms) <= (_x->>0)::int loop
            _ms := _ms || 0;
        end loop;
        _ms[(_x->>0)::int + 1] := (_x->>1)::int;
    end loop;
    update recording_take
       set sizes = array(select x::int from jsonb_array_elements_text(_l->'sizes') x),
           last_piece_at = (_l->>'last_at')::timestamptz,
           piece_ms = _ms,
           links_to = greatest(links_to, coalesce(_top, 0)),
           links_at = case when jsonb_array_length(_paths) > 0 then now() else links_at end,
           device_hash = p_device
     where id = _t.id
    returning * into _t;
    return jsonb_build_object('ok', true, 'bucket', 'student-takes', 'take', _take_json(_t, p_device), 'paths', _paths,
                              'landed', coalesce((select jsonb_agg(jsonb_build_array(n - 1, s) order by n)
                                                    from unnest(_t.sizes) with ordinality as u(s, n)
                                                   where s > 0 and n - 1 >= p_from and n - 1 < p_from + greatest(p_count, 1)), '[]'::jsonb));
end;
$function$;

create or replace function student_submit.rec_take_list(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_device text,
                                                        p_ip_hash text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- The student's own unfinished takes (one piece's, or every piece's when p_assessment_id is null). Reads only.
declare
    _in jsonb := _session_class(p_session_token, p_enrollment_id);
begin
    if _in ? 'error' then return jsonb_build_object('ok', false, 'error', _in->>'error'); end if;
    if not exists (select 1 from enrollment e where e.id = p_enrollment_id and e.withdrawn_at is null) then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    return jsonb_build_object('ok', true, 'takes', coalesce((
        select jsonb_agg(_take_json(t, p_device) order by t.started_at, t.id)
          from recording_take t
         where t.enrollment_id = p_enrollment_id and (p_assessment_id is null or t.assessment_id = p_assessment_id)), '[]'::jsonb));
end;
$function$;

create or replace function student_submit.rec_take_read(p_session_token text, p_enrollment_id uuid, p_take_id uuid, p_from integer,
                                                        p_device text, p_ip_hash text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- The names of the student's own take's pieces that landed, from p_from, 200 at a time, for the edge function's
-- short download links. Only the enrollment that recorded it. Reads only.
declare
    _in jsonb := _session_class(p_session_token, p_enrollment_id);
    _t  recording_take%rowtype;
    _l  jsonb;
begin
    if p_take_id is null or p_from is null or p_from not between 0 and 1100 then
        raise exception 'a read is a take and a piece number from 0 to 1100' using errcode = '22023';
    end if;
    if _in ? 'error' then return jsonb_build_object('ok', false, 'error', _in->>'error'); end if;
    if not exists (select 1 from enrollment e where e.id = p_enrollment_id and e.withdrawn_at is null) then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    select * into _t from recording_take where id = p_take_id and enrollment_id = p_enrollment_id;
    if _t.id is null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
    _l := public._take_landed(_t);
    return jsonb_build_object('ok', true, 'bucket', 'student-takes', 'take', _take_json(_t, p_device),
        'pieces', coalesce((select jsonb_agg(jsonb_build_object('seq', x.n - 1, 'bytes', x.s::int, 'path', public._take_prefix(_t) || (x.n - 1)::text) order by x.n)
                              from (select s, n from jsonb_array_elements_text(_l->'sizes') with ordinality as u(s, n)
                                     where s::int > 0 and n - 1 >= p_from order by n limit 200) x), '[]'::jsonb),
        'more', exists (select 1 from jsonb_array_elements_text(_l->'sizes') with ordinality as u(s, n)
                         where s::int > 0 and n - 1 >= p_from offset 200));
end;
$function$;

create or replace function student_submit.rec_take_drop(p_session_token text, p_enrollment_id uuid, p_take_id uuid, p_ip_hash text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- The student's own take deleted (Start This Part Over, Cancel, or the take kept as a part): its pieces are queued.
-- Deleting it again answers dropped: false.
declare
    _in jsonb := _send_session(p_session_token, p_enrollment_id);
    _id uuid;
begin
    if p_take_id is null then raise exception 'a take is needed' using errcode = '22023'; end if;
    if _in ? 'error' then return jsonb_build_object('ok', false, 'error', _in->>'error'); end if;
    select t.id into _id from recording_take t where t.id = p_take_id and t.enrollment_id = p_enrollment_id for update;
    if _id is null then return jsonb_build_object('ok', true, 'dropped', false); end if;
    perform set_config('fv.work_removal_reason', 'deleted', true);
    delete from recording_take where id = _id;
    perform set_config('fv.work_removal_reason', '', true);
    return jsonb_build_object('ok', true, 'dropped', true);
end;
$function$;

-- == 7. Grants: the routes to the edge function only; the helpers to no API role ==
do $grants$
declare
    _f text;
begin
    for _f in select unnest(array[
        'public._take_prefix(public.recording_take)', 'public._take_landed(public.recording_take)',
        'public._take_last_at(public.recording_take)', 'public._take_expire(uuid)', 'public._recording_take_removed()',
        'public._recording_take_left()', 'student_submit._take_json(public.recording_take,text)',
        'student_submit._take_paths(public.recording_take,integer,integer)', 'student_submit._take_hour_bytes(uuid)'
    ]) loop
        execute format('revoke all on function %s from public, anon, authenticated, service_role', to_regprocedure(_f));
    end loop;
    for _f in select unnest(array[
        'student_submit.rec_take_start(text,uuid,uuid,text,uuid,uuid,text,text)',
        'student_submit.rec_take_links(text,uuid,uuid,integer,integer,jsonb,text,text)',
        'student_submit.rec_take_list(text,uuid,uuid,text,text)', 'student_submit.rec_take_read(text,uuid,uuid,integer,text,text)',
        'student_submit.rec_take_drop(text,uuid,uuid,text)'
    ]) loop
        execute format('revoke all on function %s from public, anon, authenticated, service_role', to_regprocedure(_f));
        execute format('grant execute on function %s to service_role', to_regprocedure(_f));
        -- The student-submit login (2026112402), where it exists, as it was given the others.
        if exists (select 1 from pg_roles where rolname = 'fv_student_submit') then
            execute format('grant execute on function %s to fv_student_submit', to_regprocedure(_f));
        end if;
    end loop;
end
$grants$;

-- == 8. Three existing functions, each patched by exact edits from the body the guard checked ==
do $patch$
declare
  _edits text[][] := array[
    -- function, text to find, replacement
    array['public._work_drop_expired(uuid)',
          '    select _n + count(*) into _n from gone;
',
          '    select _n + count(*) into _n from gone;
    -- 2026120108: and a take (a recording''s safety copy) with nothing for 30 days (its trigger queues the pieces).
    _n := _n + _take_expire(p_course_id);
'],
    array['public._photo_keep_class(uuid,timestamp with time zone)',
          '        select count(*) into _parts from gone;
',
          '        select count(*) into _parts from gone;
        -- 2026120108: and every take''s safety copy, by the same rule, counted with the parts.
        with gone as (delete from recording_take t where t.course_id = p_course_id and t.started_at < _cutoff returning 1)
        select _parts + count(*) into _parts from gone;
'],
    array['public.photo_lifecycle_nightly()',
          '        select p.course_id from public.recording_part p
',
          '        select p.course_id from public.recording_part p
        union
        -- 2026120108: and every class with a take, for its 30 days and the 365-day rule
        select t.course_id from public.recording_take t
']
  ];
  _fn   text;
  _def  text;
  _hits int;
  i     int;
begin
  for _fn in select distinct _edits[k][1] from generate_subscripts(_edits, 1) k loop
    _def := pg_get_functiondef(to_regprocedure(_fn));
    if md5(_def) = (select v.becomes from (values
        -- FINGERPRINTS-BEGIN patched
        ('public._work_drop_expired(uuid)', '6bcb1445bfd4c7d2ece79572aa23f9b0'),
        ('public._photo_keep_class(uuid,timestamp with time zone)', '35af498b2f15304d9a0c9328a27644d0'),
        ('public.photo_lifecycle_nightly()', '18251ff27e181b468803616208e46931')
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
            ('public._take_prefix(public.recording_take)', '99f46c1952f76e805db172c6d65ee6c7'),
            ('public._take_landed(public.recording_take)', '61e5603cbf5e3a6d4f508fabf1464740'),
            ('public._take_last_at(public.recording_take)', '1d8fc83343dce2378df526b83e2f84cc'),
            ('public._take_expire(uuid)', 'eaf68a631105c19c58f59fc9e40c2714'),
            ('public._recording_take_removed()', '4dc3f3d52877a001cee13d8aa14e0475'),
            ('public._recording_take_left()', '956900604668bcb7d6d297709b569ac3'),
            ('student_submit._take_json(public.recording_take,text)', 'a15c4d251d61ba25aacad0f9a7051cbf'),
            ('student_submit._take_paths(public.recording_take,integer,integer)', '5d3432c8dcdd522f62c2634ceddb3d33'),
            ('student_submit._take_hour_bytes(uuid)', '6f46562acac23bf76b6b9aa2385ce50e'),
            ('student_submit.rec_take_start(text,uuid,uuid,text,uuid,uuid,text,text)', 'd75e3db8e2dbbf4e575bf2d28933e25c'),
            ('student_submit.rec_take_links(text,uuid,uuid,integer,integer,jsonb,text,text)', '013650da65f77d4d93ed441713d44de3'),
            ('student_submit.rec_take_list(text,uuid,uuid,text,text)', 'e1b5762bc51a1ad2579320cdd5af4176'),
            ('student_submit.rec_take_read(text,uuid,uuid,integer,text,text)', 'b6772bb0c34cfbf145ecb9a67595620a'),
            ('student_submit.rec_take_drop(text,uuid,uuid,text)', 'd1cd4c885b93395f2229c32dda869cec'),
            ('public._work_drop_expired(uuid)', '6bcb1445bfd4c7d2ece79572aa23f9b0'),
            ('public._photo_keep_class(uuid,timestamp with time zone)', '35af498b2f15304d9a0c9328a27644d0'),
            ('public.photo_lifecycle_nightly()', '18251ff27e181b468803616208e46931')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        if coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent') <> _f.becomes then
            raise exception '% did not come out as written. Nothing was changed.', _f.fn;
        end if;
        if has_function_privilege('anon', to_regprocedure(_f.fn), 'execute') then
            raise exception '% can be called by a visitor. Nothing was changed.', _f.fn;
        end if;
        -- This file's own: no signed-in teacher; and the helpers, not the edge function either. (The three patched
        -- functions keep the grants they had.)
        if (_f.fn like '%take%' and has_function_privilege('authenticated', to_regprocedure(_f.fn), 'execute'))
           or (_f.fn like '%take%' and _f.fn not like 'student_submit.rec!_take!_%' escape '!'
               and has_function_privilege('service_role', to_regprocedure(_f.fn), 'execute')) then
            raise exception '% can be called by a role that should not. Nothing was changed.', _f.fn;
        end if;
    end loop;
    if not has_function_privilege('service_role', to_regprocedure('student_submit.rec_take_links(text,uuid,uuid,integer,integer,jsonb,text,text)'), 'execute') then
        raise exception 'the grants did not come out as written. Nothing was changed.';
    end if;
    if (select string_agg(a.attname || ' ' || format_type(a.atttypid, a.atttypmod), ', ' order by a.attnum)
          from pg_attribute a where a.attrelid = to_regclass('public.recording_take') and a.attnum > 0 and not a.attisdropped)
       is distinct from
       -- FINGERPRINTS-BEGIN columns
       'id uuid, course_id uuid, assessment_id uuid, enrollment_id uuid, mime text, links_to integer, sizes integer[], piece_ms integer[], device_hash text, started_at timestamp with time zone, links_at timestamp with time zone, last_piece_at timestamp with time zone'
       -- FINGERPRINTS-END
    then
        raise exception 'the table did not come out as written. Nothing was changed.';
    end if;
    if not (select relrowsecurity from pg_class where oid = to_regclass('public.recording_take'))
       or has_table_privilege('authenticated', 'public.recording_take', 'select') or has_table_privilege('anon', 'public.recording_take', 'select')
       or has_table_privilege('service_role', 'public.recording_take', 'select')
       or (select count(*) from pg_trigger where tgname in ('recording_take_removed', 'recording_take_left')
              and tgrelid in (to_regclass('public.recording_take'), to_regclass('public.enrollment'), to_regclass('public.course'))) <> 3
       or not exists (select 1 from storage.buckets b where b.id = 'student-takes' and not b.public and b.file_size_limit = 262144
                        and b.allowed_mime_types = array['application/octet-stream'])
       or not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                        and policyname = 'fv_student_takes_closed' and permissive = 'RESTRICTIVE') then
        raise exception 'the table, its triggers, the bucket or its policy did not come out as written. Nothing was changed.';
    end if;
end
$lastcheck$;

commit;
