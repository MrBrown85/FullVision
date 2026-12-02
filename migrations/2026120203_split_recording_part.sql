-- 2026120203_split_recording_part.sql: Split Here on a part kept on the server (one stored file, two parts).
-- NOT APPLIED. Apply only on Colin's OK.
--
-- == Why ==
-- Colin, Dec 1 2026: "kids will want that feature- to be able to split something they recorded yesterday- they like to
-- add commercials and rerecord parts they forgot. or other kids can add their parts in the middles". Until now Split
-- Here worked only while the part's sound was still on the device: the page uploaded the file again as a new part. A
-- part saved on an earlier visit, on another device or from a file lives only on the server. The plan's rule
-- (docs/plans/audio-submissions-plan.md): parts are edited as start and end times, and the sound is never re-encoded.
-- So the server makes the second half as a second part that points at the same stored file with its own kept ranges;
-- the file is never cut, copied, uploaded again or re-encoded.
--
-- == What it adds ==
--   1. public.recording_part.file_id (uuid, null): set on a part made by a split, naming the part whose file it plays
--      (the id its file was first stored under). Null on every other part: a part plays its own file. A part's path
--      is <class>/<piece>/<student>/<file_id, else its own id>, so the two halves of a split have the same path.
--   2. student_submit.rec_part_split (the edge function's rec-part-split route): splits a part at a moment of its
--      file. The first half keeps its id, name and place, and keeps what was kept before that moment; the second is a
--      new part, unnamed, right after it in the group's order, keeping the rest, with the same file, length, peaks,
--      speakers, type, size and recording time. The group's parts are numbered again 1, 2, 3. Rules, as a change to
--      what is kept (rec_part_update) has them: only the student who recorded the part (not_yours); only while the
--      piece is open (work_closed) and the recording is not sent and held (already_sent); not a part still uploading
--      (uploading); not past 60 parts (too_many_parts); the student's recording writes (600 an hour); and the moment
--      inside a kept range with at least a second of kept sound on each side (bad_split). The same request id again
--      answers the same two parts (replayed), whatever has happened since: it is idempotent.
--
-- == What it changes that exists ==
--   recording_part's unique constraint on path (recording_part_path_key) becomes a plain index (recording_part_path):
--   two parts may now share one file. Its check recording_part_path_shape now reads the last name as file_id when it
--   is set, else the part's own id (as before for every row there is).
--   public._recording_part_removed      a part going queues its file only when no other part still plays it. The
--                                       halves going in one statement (the piece, student or class going, the
--                                       365-day rule) queue it once.
--   public._work_class_full             a class's 5 GB counts a stored file once, however many parts play it.
--   student_submit.rec_part_start       the student's own 1 GB an hour of uploads leaves out a split's second half
--   student_submit._take_hour_bytes     (nothing was uploaded for it).
--   student_submit.rec_links            each part also says the file it plays (`file`), so the edge function checks a
--                                       name it signs is that file's.
-- Each function is patched by exact edits, only if it is exactly as live has it (migrations/baseline).
--
-- == What it does to existing rows ==
-- Nothing. The new column is null on every row (no rewrite), which keeps every path's check exactly as it was; the
-- unique index is replaced by a plain one over the same column; no row, file or queue entry is touched. Until a student
-- splits a part, every part has its own file, so each patched function answers exactly as before.
--
-- == What applying it accepts ==
-- Nothing changes until the edge function with the rec-part-split route is deployed and an app that asks it is
-- released. After that, a split part's two halves share one stored file, in Canada, as before; the file goes when the
-- last part playing it goes, by any of the ways a part goes today.
--
-- == What it depends on ==
-- 2026120101, 2026120102 and 2026120108 (recording_part, the rec_* functions, _take_hour_bytes), each function it calls
-- or patches as live has it (the guard checks their md5s). Not collation, locale, time zone, search path or the
-- applying role: each function pins its search path, grants are explicit, and the file has no backslash and no
-- non-ASCII character.
--
-- == Locks ==
-- Taken first, held to commit for a moment: access exclusive on public.recording_part (its column, constraint and
-- index). A student's part write in flight is waited for up to five seconds; past that the file stops with "lock
-- timeout" and nothing applied: run it again. One transaction.
--
-- == How to apply ==
-- Only on Colin's OK. Tested on a throwaway PostgreSQL 17, ICU en-US and C (local-test/sections/2026-12-01-split-part.md).
--   0. local-test/split-part-live-precheck.sql, read-only. Expected: no rows.
--   1. local-test/split-part-live-counts.sql, read-only. Note the numbers.
--   2. This whole file as one migration named split_recording_part.
--   3. local-test/split-part-live-postcheck.sql. Every row ok. Then the counts file again: the same numbers.
--   4. Deploy student-submit (the rec-part-split route and rec-links' check of `file`).
-- Undo: local-test/split-part-undo.sql. PART 0 alone is the stop that deletes nothing.
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

lock table public.recording_part in access exclusive mode;

do $guard$
declare
    _f   record;
    _md5 text;
    _me  oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    if to_regclass('public.recording_part') is null or to_regclass('public.recording_take') is null then
        raise exception '2026120101, 2026120102 and 2026120108 first. Nothing was changed.';
    end if;
    if (select relowner from pg_class where oid = to_regclass('public.recording_part')) is distinct from _me
       or not has_schema_privilege('student_submit', 'create') then
        raise exception 'Run this as the owner of public.recording_part and the student_submit schema (% is not). Nothing was changed.', current_user;
    end if;
    -- What the new function calls, as live has it.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relied
            ('student_submit._send_session(text,uuid)', 'c39242f54850eeeada19945ac8123644'),
            ('student_submit._rec_ctx(text,uuid,uuid,boolean)', '323fad058910c01e936cd4b5ddb7a063'),
            ('student_submit._rec_members(uuid,uuid)', '905b57388936d3aa8c1113c70840ae2b'),
            ('student_submit._rec_locked(uuid,uuid[])', 'cfd81264c5e903136536bc52e4832794'),
            ('student_submit._write_limit(uuid,text,integer)', 'c2edfa96402a2eb7a839db3c106e11a9'),
            ('student_submit._rec_part_json(public.recording_part)', 'c6bd6a3e846d58ad06d76e378809ee41'),
            ('public._rec_kept_ms(jsonb)', 'b0d090f901ddbced6ba7823308c40888')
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
            ('public._recording_part_removed()', 'ccb924bbe5e9b6d8d9fe2217cc1edb36', '3ade9dae83e384e350b822011c3ddab8'),
            ('public._work_class_full(uuid,jsonb)', 'dd7995cc01d7b0655483e9c0d05ec035', 'f63d13d315a5ec33310ad6a26d7b2240'),
            ('student_submit.rec_part_start(text,uuid,uuid,text,integer,jsonb,text,bigint,uuid,text)', 'b9676023ebe75f158f1d25f574832eb5', '9181024c1de56b7dfdfaf44ea40a6351'),
            ('student_submit._take_hour_bytes(uuid)', '6f46562acac23bf76b6b9aa2385ce50e', 'b0c88952815d0b87885c5834306639c9'),
            ('student_submit.rec_links(text,uuid,uuid,text)', 'f449fcb817ba321671147fb3723c9e8a', 'a2d425246349070937dabe1983d7bbdd')
            -- FINGERPRINTS-END
        ) as v(fn, before, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.before and _md5 <> _f.becomes then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.before;
        end if;
    end loop;
    -- New: absent, or as this file leaves it.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN new
            ('student_submit.rec_part_split(text,uuid,uuid,integer,uuid,text)', 'b068acbcfc0fa7d7bc77189512c93535')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> 'absent' and _md5 <> _f.becomes then
            raise exception '% already exists and is not as this file leaves it (found %). Nothing was changed.', _f.fn, _md5;
        end if;
    end loop;
    if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'student_submit' and p.proname = 'rec_part_split'
                  and p.oid is distinct from to_regprocedure('student_submit.rec_part_split(text,uuid,uuid,integer,uuid,text)')::oid) then
        raise exception 'a function named rec_part_split with other arguments is there. Nothing was changed.';
    end if;
    -- The table: as live has it (its columns, in order), or as this file leaves it.
    if (select string_agg(a.attname || ' ' || format_type(a.atttypid, a.atttypmod), ', ' order by a.attnum)
          from pg_attribute a where a.attrelid = to_regclass('public.recording_part') and a.attnum > 0 and not a.attisdropped)
       not in (
           -- FINGERPRINTS-BEGIN columns
           'id uuid, course_id uuid, assessment_id uuid, enrollment_id uuid, position integer, name text, ms integer, keep jsonb, peaks jsonb, speakers uuid[], mime text, declared_bytes bigint, bytes bigint, sha256 text, status text, path text, request_id uuid, removed_at timestamp with time zone, created_at timestamp with time zone, updated_at timestamp with time zone, ready_at timestamp with time zone',
           'id uuid, course_id uuid, assessment_id uuid, enrollment_id uuid, position integer, name text, ms integer, keep jsonb, peaks jsonb, speakers uuid[], mime text, declared_bytes bigint, bytes bigint, sha256 text, status text, path text, request_id uuid, removed_at timestamp with time zone, created_at timestamp with time zone, updated_at timestamp with time zone, ready_at timestamp with time zone, file_id uuid'
           -- FINGERPRINTS-END
       ) then
        raise exception 'public.recording_part is not as this file was written against. Nothing was changed.';
    end if;
    if exists (select 1 from pg_constraint where conrelid = to_regclass('public.recording_part') and conname = 'recording_part_path_shape'
                and pg_get_constraintdef(oid) not in (
                    -- FINGERPRINTS-BEGIN shape
                    'CHECK ((path = (((((((course_id)::text || ''/''::text) || (assessment_id)::text) || ''/''::text) || (enrollment_id)::text) || ''/''::text) || (id)::text)))',
                    'CHECK ((path = (((((((course_id)::text || ''/''::text) || (assessment_id)::text) || ''/''::text) || (enrollment_id)::text) || ''/''::text) || (COALESCE(file_id, id))::text)))'
                    -- FINGERPRINTS-END
                )) then
        raise exception 'recording_part_path_shape is not as this file was written against. Nothing was changed.';
    end if;
end
$guard$;

-- == 1. The table: a part may play another part's file ==
alter table public.recording_part add column if not exists file_id uuid;
comment on column public.recording_part.file_id is
    'Set on a part made by Split Here (2026120203): the id its file was first stored under, which its path ends with. Null: the part plays its own file. Two parts with one path play one file; the file goes when the last of them goes.';

do $table$
begin
    if exists (select 1 from pg_constraint where conrelid = 'public.recording_part'::regclass and conname = 'recording_part_path_key') then
        alter table public.recording_part drop constraint recording_part_path_key;
    end if;
    if to_regclass('public.recording_part_path') is null then
        create index recording_part_path on public.recording_part (path);
    end if;
    alter table public.recording_part drop constraint if exists recording_part_path_shape;
    alter table public.recording_part add constraint recording_part_path_shape
        check (path = course_id::text || '/' || assessment_id::text || '/' || enrollment_id::text || '/' || coalesce(file_id, id)::text);
    if not exists (select 1 from pg_constraint where conrelid = 'public.recording_part'::regclass and conname = 'recording_part_file_not_self') then
        alter table public.recording_part add constraint recording_part_file_not_self check (file_id is distinct from id);
    end if;
end
$table$;

-- == 2. Split Here ==
create or replace function student_submit.rec_part_split(p_session_token text, p_enrollment_id uuid, p_part_id uuid, p_at integer,
                                                         p_request_id uuid, p_ip_hash text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- Split Here (2026120203): the part splits at p_at, milliseconds into its file. The first half keeps its id, name and
-- place, and what was kept before p_at; the second is a new part right after it, keeping the rest, playing the same
-- file (file_id). Nothing is uploaded, cut or copied. Only the student who recorded the part, while the piece is
-- open and the recording not sent; p_at inside a kept range with a second of kept sound on each side. The same
-- request again answers the same two parts.
declare
    _a     uuid := (select p.assessment_id from recording_part p where p.id = p_part_id);
    _ctx   jsonb;
    _m     uuid[];
    _p     recording_part%rowtype;
    _n     recording_part%rowtype;
    _first jsonb;
    _rest  jsonb;
    _order uuid[];
    _at    int;
    _lim   jsonb;
begin
    if p_request_id is null or p_at is null or p_at not between 1 and 10800000 then
        raise exception 'a split is a part, a moment of its file (at most 3 hours) and a request id' using errcode = '22023';
    end if;
    if p_part_id is null or _a is null then
        _ctx := _send_session(p_session_token, p_enrollment_id);
        return jsonb_build_object('ok', false, 'error', coalesce(_ctx->>'error', 'not_found'));
    end if;
    _ctx := _rec_ctx(p_session_token, p_enrollment_id, _a, true);
    if _ctx ? 'error' then return jsonb_build_object('ok', false, 'error', _ctx->>'error'); end if;
    _m := _rec_members(_a, p_enrollment_id);
    select * into _p from recording_part where id = p_part_id and enrollment_id = any (_m) and removed_at is null for update;
    if _p.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
    -- The same request again: the two parts it made, as they are now.
    select * into _n from recording_part where enrollment_id = p_enrollment_id and request_id = p_request_id;
    if found then
        if _n.file_id is distinct from coalesce(_p.file_id, _p.id) then
            raise exception 'that request id was used for something else' using errcode = '22023';
        end if;
        return jsonb_build_object('ok', true, 'replayed', true, 'part', _rec_part_json(_p), 'second', _rec_part_json(_n),
                                  'order', to_jsonb(array(select p.id from recording_part p
                                                           where p.assessment_id = _a and p.enrollment_id = any (_m) and p.removed_at is null
                                                           order by p.position, p.created_at, p.id)));
    end if;
    if _ctx->>'refusal' is not null then return jsonb_build_object('ok', false, 'error', _ctx->>'refusal'); end if;
    -- Changes, like a send, only while the piece is open.
    if not (_ctx->>'open')::boolean then
        return jsonb_build_object('ok', false, 'error', 'work_closed', 'closed_on', _ctx->'closes_on');
    end if;
    if _rec_locked(_a, _m) then return jsonb_build_object('ok', false, 'error', 'already_sent'); end if;
    -- A split changes what is kept: only the student who recorded the part (rec_part_update's rule).
    if _p.enrollment_id <> p_enrollment_id then return jsonb_build_object('ok', false, 'error', 'not_yours'); end if;
    if _p.status <> 'ready' then return jsonb_build_object('ok', false, 'error', 'uploading'); end if;
    -- What each half keeps: the kept ranges before p_at, and from p_at on (each range cut at p_at). p_at is inside a
    -- kept range, with at least a second of kept sound on each side (kept time, not file time).
    _first := (select jsonb_agg(jsonb_build_array((r->>0)::int, least((r->>1)::int, p_at)) order by n)
                 from jsonb_array_elements(_p.keep) with ordinality as e(r, n) where (r->>0)::int < p_at);
    _rest := (select jsonb_agg(jsonb_build_array(greatest((r->>0)::int, p_at), (r->>1)::int) order by n)
                from jsonb_array_elements(_p.keep) with ordinality as e(r, n) where (r->>1)::int > p_at);
    if public._rec_kept_ms(coalesce(_first, '[]'::jsonb)) < 1000 or public._rec_kept_ms(coalesce(_rest, '[]'::jsonb)) < 1000
       or not exists (select 1 from jsonb_array_elements(_p.keep) r where p_at between (r->>0)::int and (r->>1)::int) then
        return jsonb_build_object('ok', false, 'error', 'bad_split');
    end if;
    _lim := _write_limit((_ctx->>'card_id')::uuid, 'recording', 600);
    if _lim is not null then return _lim; end if;
    if (select count(*) from recording_part p where p.assessment_id = _a and p.enrollment_id = any (_m) and p.removed_at is null) >= 60 then
        return jsonb_build_object('ok', false, 'error', 'too_many_parts');
    end if;
    insert into recording_part (id, course_id, assessment_id, enrollment_id, position, name, ms, keep, peaks, speakers, mime,
                                declared_bytes, bytes, sha256, status, path, file_id, request_id, created_at, updated_at, ready_at)
    values (gen_random_uuid(), _p.course_id, _p.assessment_id, _p.enrollment_id, _p.position, null, _p.ms, _rest, _p.peaks,
            _p.speakers, _p.mime, _p.declared_bytes, _p.bytes, _p.sha256, 'ready', _p.path, coalesce(_p.file_id, _p.id),
            p_request_id, _p.created_at, now(), now())
    returning * into _n;
    update recording_part set keep = _first, updated_at = now() where id = _p.id returning * into _p;
    -- The second half right after the first; the group's parts numbered again 1, 2, 3 (as rec_part_move does).
    _order := array(select p.id from recording_part p
                     where p.assessment_id = _a and p.enrollment_id = any (_m) and p.removed_at is null and p.id <> _n.id
                     order by p.position, p.created_at, p.id);
    _at := array_position(_order, _p.id);
    _order := _order[1:_at] || _n.id || _order[_at + 1:];
    update recording_part p set position = x.n
      from unnest(_order) with ordinality as x(id, n)
     where p.id = x.id and p.position is distinct from x.n::int;
    select * into _n from recording_part where id = _n.id;
    return jsonb_build_object('ok', true, 'replayed', false, 'part', _rec_part_json(_p), 'second', _rec_part_json(_n),
                              'order', to_jsonb(_order));
end;
$function$;

do $grants$
begin
    revoke all on function student_submit.rec_part_split(text, uuid, uuid, integer, uuid, text) from public, anon, authenticated, service_role;
    grant execute on function student_submit.rec_part_split(text, uuid, uuid, integer, uuid, text) to service_role;
    -- The student-submit login (2026112402), where it exists, as it was given the others.
    if exists (select 1 from pg_roles where rolname = 'fv_student_submit') then
        grant execute on function student_submit.rec_part_split(text, uuid, uuid, integer, uuid, text) to fv_student_submit;
    end if;
end
$grants$;

-- == 3. Five existing functions, each patched by exact edits from the body the guard checked ==
do $patch$
declare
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
  _fn   text;
  _def  text;
  _hits int;
  i     int;
begin
  for _fn in select distinct _edits[k][1] from generate_subscripts(_edits, 1) k loop
    _def := pg_get_functiondef(to_regprocedure(_fn));
    if md5(_def) = (select v.becomes from (values
        -- FINGERPRINTS-BEGIN patched
        ('public._recording_part_removed()', '3ade9dae83e384e350b822011c3ddab8'),
        ('public._work_class_full(uuid,jsonb)', 'f63d13d315a5ec33310ad6a26d7b2240'),
        ('student_submit.rec_part_start(text,uuid,uuid,text,integer,jsonb,text,bigint,uuid,text)', '9181024c1de56b7dfdfaf44ea40a6351'),
        ('student_submit._take_hour_bytes(uuid)', 'b0c88952815d0b87885c5834306639c9'),
        ('student_submit.rec_links(text,uuid,uuid,text)', 'a2d425246349070937dabe1983d7bbdd')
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

-- == 4. Everything came out as written ==
do $lastcheck$
declare
    _f record;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN check
            ('student_submit.rec_part_split(text,uuid,uuid,integer,uuid,text)', 'b068acbcfc0fa7d7bc77189512c93535'),
            ('public._recording_part_removed()', '3ade9dae83e384e350b822011c3ddab8'),
            ('public._work_class_full(uuid,jsonb)', 'f63d13d315a5ec33310ad6a26d7b2240'),
            ('student_submit.rec_part_start(text,uuid,uuid,text,integer,jsonb,text,bigint,uuid,text)', '9181024c1de56b7dfdfaf44ea40a6351'),
            ('student_submit._take_hour_bytes(uuid)', 'b0c88952815d0b87885c5834306639c9'),
            ('student_submit.rec_links(text,uuid,uuid,text)', 'a2d425246349070937dabe1983d7bbdd')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        if coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent') <> _f.becomes then
            raise exception '% did not come out as written. Nothing was changed.', _f.fn;
        end if;
        if has_function_privilege('anon', to_regprocedure(_f.fn), 'execute')
           or (_f.fn like 'student_submit.rec!_part!_split%' escape '!' and has_function_privilege('authenticated', to_regprocedure(_f.fn), 'execute')) then
            raise exception '% can be called by a role that should not. Nothing was changed.', _f.fn;
        end if;
    end loop;
    if not has_function_privilege('service_role', to_regprocedure('student_submit.rec_part_split(text,uuid,uuid,integer,uuid,text)'), 'execute') then
        raise exception 'the grants did not come out as written. Nothing was changed.';
    end if;
    if exists (select 1 from pg_constraint where conrelid = 'public.recording_part'::regclass and conname = 'recording_part_path_key')
       or to_regclass('public.recording_part_path') is null
       or not exists (select 1 from pg_attribute where attrelid = 'public.recording_part'::regclass and attname = 'file_id' and not attisdropped) then
        raise exception 'the table did not come out as written. Nothing was changed.';
    end if;
end
$lastcheck$;

commit;
