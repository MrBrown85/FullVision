-- Every stored file the class needs, where it is now, and what it is to be: the row, and its name in the bucket "work",
-- <class>/<id>. scripts/copy-class-files.mjs copies them first, and fv_move.stored has each that arrived just as it was, so a
-- row is made only for a file that is there, with the size and hash it really has.
create table if not exists fv_move.stored (
    bucket text   not null,
    path   text   not null,
    bytes  bigint not null,
    sha256 text,             -- null: a small copy, or a sound, which need none
    primary key (bucket, path)
);

create or replace function fv_move.type_of(p_path text) returns text
language sql immutable set search_path = '' as $$
    select case lower(substring(p_path from '\.([a-z0-9]+)$'))
        when 'jpg' then 'image/jpeg' when 'webp' then 'image/webp' when 'pdf' then 'application/pdf' when 'html' then 'text/html'
        when 'txt' then 'text/plain' when 'epub' then 'application/epub+zip'
        when 'docx' then 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        when 'doc' then 'application/msword' when 'pages' then 'application/vnd.apple.pages'
        when 'ppt' then 'application/vnd.ms-powerpoint'
        when 'pptx' then 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
        when 'xls' then 'application/vnd.ms-excel'
        when 'xlsx' then 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        when 'key' then 'application/vnd.apple.keynote' when 'numbers' then 'application/vnd.apple.numbers' end
$$;

-- An id worked out here (fv_move.slot) is for what today had first. What was made on the new side and copied back has its own id
-- there already and is known by it, or the clock would bring it over a second time.
create or replace function fv_move.files(p_class uuid) returns table (
    id uuid, handin_id uuid, assessment_id uuid, bulletin_id uuid, part_of uuid, kind text, place integer, rotation smallint,
    title text, url text, type text, width integer, height integer, audio jsonb, stored_as uuid, by_student boolean,
    arrived_at timestamptz, gone_at timestamptz, bucket text, path text, small_path text, sha256 text)
language sql stable set search_path = '' as $$
    select f.id, s.id, null::uuid, null::uuid, null::uuid, 'page', f.page::integer, f.rotation, null::text, null::text, 'image/jpeg', f.width,
           f.height, null::jsonb, null::uuid, f.added_by = 'student', s.sent_at, null::timestamptz, 'student-photos',
           f.path, f.thumb_path, f.sha256
      from public.submission_file f join public.submission s on s.id = f.submission_id where s.course_id = p_class and s.state = 'sent'
    union all
    select coalesce((select h.id from fv.file h where h.handin_id = s.id and h.kind = 'original' order by h.gone_at is not null, h.id limit 1),
                    fv_move.slot('original', s.id::text)), s.id, null, null, null, 'original', 0, 0::smallint, null, null, fv_move.type_of(o.path), null,
           null, null, null, o.added_by = 'student', o.ready_at, null, 'work-originals', o.path, null, o.sha256
      from public.submission_original o join public.submission s on s.id = o.submission_id
     where s.course_id = p_class and s.state = 'sent' and o.status = 'ready'
    union all
    select coalesce((select h.id from fv.file h where h.handin_id = s.id and h.audio->>'part' = x.part->>'id' order by h.gone_at is not null, h.id limit 1),
                    fv_move.slot('sound', s.id::text, x.part->>'id')), s.id, null, null, null, 'audio', x.at::integer, 0::smallint, null, null,
           x.part->>'mime', null, null,
           jsonb_build_object('part', x.part->'id', 'name', x.part->'name', 'by', x.part->'by', 'speakers', x.part->'speakers',
                              'ms', x.part->'ms', 'keep', x.part->'keep', 'peaks', coalesce(p.peaks, '[]')),
           coalesce(p.file_id, (x.part->>'id')::uuid), true, coalesce(p.ready_at, r.sent_at), null, 'student-audio',
           coalesce(p.path, concat_ws('/', s.course_id, s.assessment_id, x.part->>'by', x.part->>'id')), null, null
      from public.submission_recording r join public.submission s on s.id = r.submission_id
     cross join lateral jsonb_array_elements(r.parts) with ordinality x (part, at)
      left join public.recording_part p on p.id = (x.part->>'id')::uuid
     where s.course_id = p_class and s.state = 'sent'
    union all
    select r.id, null, r.assessment_id, null, null, case r.kind when 'link' then 'link' else 'handout' end, r.position, 0::smallint, r.title,
           r.url, case when r.kind = 'pdf' then case when r.original_status = 'ready' then 'application/pdf' end
                       else fv_move.type_of('.' || r.kind) end,
           null, null, null, null, false, r.updated_at, null,
           case when r.kind <> 'link' and (r.kind <> 'pdf' or r.original_status = 'ready') then 'handout-files' end,
           r.course_id || '/' || r.id || '.' || r.kind, null, null
      from public.assessment_resource r where r.course_id = p_class and r.status = 'ready'
    union all
    select coalesce((select h.id from fv.file h where h.part_of = r.id and h.position = n order by h.gone_at is not null, h.id limit 1),
                    fv_move.slot('page', r.id::text, n::text)), null, r.assessment_id, null, r.id, 'page', n, 0::smallint, null, null, 'image/jpeg', null, null,
           null, null, false, r.updated_at, null, 'student-photos', r.course_id || '/handouts/' || r.id || '/' || n || '.jpg', null, null
      from public.assessment_resource r cross join lateral generate_series(1, r.page_count) n
     where r.course_id = p_class and r.status = 'ready' and r.kind = 'pdf'
    union all
    select coalesce((select (x.made->'pages'->>(n - 1))::uuid from fv.bulletin h cross join lateral jsonb_array_elements(h.files) x (made)
                      where h.id = b.id and fv_move.slot('bulletinfile', x.made->'pages'->>0) = f.id limit 1),   -- as 240-back-note.sql names it
                    fv_move.slot('page', f.id::text, n::text)), null, null, f.bulletin_id, null, 'page', n, 0::smallint, null, null, 'image/jpeg', null, null,
           null, null, false, f.created_at, null, 'bulletin-files', f.course_id || '/' || f.id || '/' || n || '.jpg', null, null
      from public.bulletin_file f join public.bulletin b on b.id = f.bulletin_id cross join lateral generate_series(1, f.page_count) n
     where f.course_id = p_class and f.status = 'ready' and b.posted_at is not null
    union all
    select p.id, null, p.assessment_id, null, null, 'picture', 0, 0::smallint, p.description, null, p.mime, null, null, null, null, false,
           p.updated_at, null, 'quiz-pictures',
           concat_ws('/', p.course_id, p.assessment_id, p.id) || case p.mime when 'image/webp' then '.webp' else '.jpg' end, null, null
      from public.quiz_picture p where p.course_id = p_class and p.status = 'ready'
$$;

-- What is to be copied, and the name each goes by. A sound in two parts is one file. needs_hash: its row must have one, and
-- today keeps none.
create or replace function fv_move.to_copy(p_class uuid) returns table (bucket text, path text, name text, sha256 text, needs_hash boolean)
language sql stable set search_path = '' as $$
    select distinct on (2, 1) * from (
        select bucket, path, p_class || '/' || coalesce(stored_as, id), sha256, sha256 is null and kind <> 'audio' from fv_move.files(p_class) where bucket is not null
        union all
        select bucket, small_path, p_class || '/' || id || '-small', null, false from fv_move.files(p_class) where small_path is not null
        union all
        select 'student-audio', p.path, p_class || '/' || p.id, p.sha256, false from public.recording_part p
         where p.course_id = p_class and p.status = 'ready' and p.removed_at is null and p.file_id is null) x (bucket, path, name, sha256, needs_hash)
     order by 2, 1, 4 nulls last
$$;

-- The script's two calls, for the storage key alone. What is left to copy:
create or replace function public.move_files_left(p_class uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
    select coalesce(jsonb_agg(to_jsonb(c)), '[]') from fv_move.to_copy(p_class) c
     where not exists (select 1 from fv_move.stored s where (s.bucket, s.path) = (c.bucket, c.path))
$$;
-- and what it says it copied: [{ bucket, path, name, sha256 }]. A copy is taken as arrived when storage has it at the size and
-- with the fingerprint (md5) of the one it was made from. Answers those that aren't.
create or replace function public.move_files_came(p_files jsonb) returns jsonb
language sql security definer set search_path = '' as $$
    with said as (select * from jsonb_to_recordset(p_files) x (bucket text, path text, name text, sha256 text)),
    same as (
        select s.*, (f.metadata->>'size')::bigint as bytes
          from said s join storage.objects f on (f.bucket_id, f.name) = (s.bucket, s.path)
          join storage.objects t on t.bucket_id = 'work' and t.name = s.name
         where f.metadata->>'size' = t.metadata->>'size' and f.metadata->>'eTag' = t.metadata->>'eTag'
           and trim(both '"' from f.metadata->>'eTag') ~ '^[0-9a-f]{32}$'),
    kept as (
        insert into fv_move.stored (bucket, path, bytes, sha256) select bucket, path, bytes, sha256 from same
            on conflict (bucket, path) do update set bytes = excluded.bytes, sha256 = excluded.sha256)
    select coalesce(jsonb_agg(to_jsonb(s)), '[]') from said s where not exists (select 1 from same x where (x.bucket, x.path) = (s.bucket, s.path))
$$;
revoke all on function public.move_files_left(uuid), public.move_files_came(jsonb) from public, anon, authenticated;
grant execute on function public.move_files_left(uuid), public.move_files_came(jsonb) to service_role;

-- What waits to be copied, or isn't as it was. Only the move of a whole class stops for it (900-whole.sql). After that it holds
-- back what it came with, a handout with all its pages, or work not here yet, and a page added to work already here waits alone.
create or replace function fv_move.waiting(p_class uuid) returns table (whole uuid, handin_id uuid)
language sql stable set search_path = '' as $$
    select coalesce(f.part_of, f.id), f.handin_id from fv_move.files(p_class) f
     where f.bucket is not null
       and (not exists (select 1 from fv_move.stored s where (s.bucket, s.path) = (f.bucket, f.path) and s.sha256 is not distinct from coalesce(f.sha256, s.sha256))
            or f.small_path is not null and not exists (select 1 from fv_move.stored s where (s.bucket, s.path) = (f.bucket, f.small_path)))
$$;

-- The same as things to look for: work handed in, a page added to work already here, a handout, a quiz's picture, or a bulletin.
-- What the new side has, or had and deleted, waits for nothing.
create or replace function fv_move.waits(p_class uuid) returns table (thing text, id uuid, part text, files bigint)
language sql stable set search_path = '' as $$
    select x.thing, x.id, x.part, count(distinct f.id) from fv_move.waiting(p_class) w
      join fv_move.files(p_class) f on coalesce(f.part_of, f.id) = w.whole and f.handin_id is not distinct from w.handin_id
     cross join lateral (select case when f.bulletin_id is not null then 'bulletin' when f.handin_id is not null and not exists (select 1 from fv.handin h where h.id = f.handin_id)
                                     then 'handin' else 'file' end) k (thing)
     cross join lateral (select k.thing, case k.thing when 'bulletin' then f.bulletin_id when 'handin' then f.handin_id else w.whole end,
                                case when k.thing = 'bulletin' and exists (select 1 from fv.bulletin b where b.id = f.bulletin_id) then 'files' else '' end) x (thing, id, part)
     where not exists (select 1 from fv.file n where n.id = f.id)
       and not exists (select 1 from fv_move.known n where n.class_id = p_class and n.thing = 'file' and n.id = f.id)
     group by 1, 2, 3
$$;

-- Which hand-in of a student's this is for a piece. With the clock stopped (295-late-alone.sql) it may meet another here by the
-- same number. If that one was on both sides and today's has it no more, a teacher put this in its place there: it is the next
-- one here, and the one it replaced stays. If that one is new here, none: this is left where it is, and noted.
create or replace function fv_move.version_here(s public.submission) returns smallint
language plpgsql stable set search_path = '' as $$
declare
    _here uuid;
begin
    if coalesce(current_setting('fv_move.is_alone', true), '') <> 'on' then return s.version; end if;
    select h.id into _here from fv.handin h where h.id <> s.id and h.gone_at is null
       and (h.student_id, h.assessment_id, h.version) = (s.enrollment_id, s.assessment_id, s.version);
    if _here is null then return s.version; end if;
    if exists (select 1 from public.submission t where t.id = _here and t.state = 'sent')
       or not exists (select 1 from fv_move.agreed a where (a.class_id, a.thing, a.id) = (s.course_id, 'handin', _here)) then return null; end if;
    return (select max(h.version) + 1 from fv.handin h where (h.student_id, h.assessment_id) = (s.enrollment_id, s.assessment_id));
end;
$$;

-- Work handed in. One on its way isn't moved: the page starts it again.
create or replace function fv_move.handins(p_class uuid) returns void
language plpgsql set search_path = '' as $$
declare
    _files   uuid[];
    _handins uuid[];
begin
    select coalesce(array_agg(whole), '{}'), coalesce(array_agg(handin_id) filter (where handin_id is not null), '{}') into _files, _handins from fv_move.waiting(p_class);

    insert into fv.handin (id, class_id, student_id, assessment_id, version, on_paper, by_student, is_late, note, followed_plan,
                           link, writing, recording, transcript, request_id, created_at, number)
    select s.id, s.course_id, s.enrollment_id, s.assessment_id, fv_move.version_here(s), s.on_paper, s.sent_by = 'student' and not s.on_paper, s.is_late,
           s.note, s.followed_plan,
           case when l.submission_id is not null then jsonb_build_object('url', l.url, 'by', l.sent_by, 'at', l.added_at, 'request', l.request_id) end,
           w.body,
           case when r.submission_id is not null then jsonb_build_object('ms', r.ms, 'by', r.sent_by, 'at', r.sent_at, 'isLate', r.is_late,
                                                                         'request', r.request_id, 'transcript', r.transcript) end,
           t.transcript, s.request_id, s.sent_at, fv_move.turn(p_class)
      from public.submission s
      left join public.submission_link l on l.submission_id = s.id
      left join public.submission_writing w on w.submission_id = s.id
      left join public.submission_recording r on r.submission_id = s.id
      left join public.recording_transcript t on t.submission_id = s.id
     where s.course_id = p_class and s.state = 'sent' and s.id <> all (_handins)
       and not exists (select 1 from fv.handin h where h.id = s.id) and fv_move.version_here(s) is not null
        on conflict (id) do nothing;

    insert into fv.file (id, class_id, handin_id, assessment_id, bulletin_id, part_of, kind, position, rotation, title, url, type, bytes,
                         small_bytes, sha256, width, height, audio, stored_as, by_student, arrived_at, gone_at, number)
    select f.id, p_class, f.handin_id, f.assessment_id, f.bulletin_id, f.part_of, f.kind, f.place, f.rotation, f.title, f.url, f.type,
           s.bytes, t.bytes, s.sha256, f.width, f.height, f.audio, f.stored_as, f.by_student,
           case when s.path is not null then coalesce(f.arrived_at, now()) end, f.gone_at, fv_move.turn(p_class)
      from fv_move.files(p_class) f
      left join fv_move.stored s on (s.bucket, s.path) = (f.bucket, f.path)
      left join fv_move.stored t on (t.bucket, t.path) = (f.bucket, f.small_path)
     where coalesce(f.part_of, f.id) <> all (_files)
       and (f.bulletin_id is null or exists (select 1 from fv.bulletin b where b.id = f.bulletin_id))
       and (f.handin_id is null or exists (select 1 from fv.handin h where h.id = f.handin_id))
       and not exists (select 1 from fv_move.known n where n.class_id = p_class and n.thing = 'file' and n.id = f.id)
        on conflict do nothing;
end;
$$;

-- A mark made on the new side goes by its own id on today's side too, with mk- before one that is a level (230-back-sent.sql).
create or replace function fv_move.markup_here(p_handin uuid, p_key text) returns uuid
language sql stable set search_path = '' as $$
    select k.id from fv.markup k where k.handin_id = p_handin and p_key in (k.id::text, 'mk-' || k.id)
$$;

-- The teacher's marks on what is here, one row each. What a student was given stays as they were given it.
create or replace function fv_move.markups(p_class uuid) returns void
language sql set search_path = '' as $$
    insert into fv.markup (id, class_id, handin_id, file_id, put, given, given_at, gone_at, number)
    with page as (
        select s.id as handin, f.id as file, f.id as home, coalesce(m.working->'marks', '[]') as now, m.given->'marks' as given,
               m.given_at, m.working_at
          from public.markup m join public.submission_file f on f.id = m.file_id join public.submission s on s.id = f.submission_id
         where m.course_id = p_class and s.state = 'sent' and exists (select 1 from fv.file h where h.id = f.id)
        union all
        select s.id, null, s.id, coalesce(c.working->'comments', '[]'), c.given->'comments', c.given_at, c.working_at
          from public.writing_comments c join public.submission s on s.id = c.submission_id
         where s.course_id = p_class and exists (select 1 from fv.handin h where h.id = s.id)),
    -- By its own id, or by its place where it has none.
    now as (select home, coalesce(m->>'id', '#' || i) as key, m - 'id' as put, i
              from page cross join lateral jsonb_array_elements(now) with ordinality x (m, i)),
    had as (select home, coalesce(m->>'id', '#' || i) as key, m - 'id' as given, i
              from page cross join lateral jsonb_array_elements(coalesce(given, '[]')) with ordinality x (m, i)),
    mark as (select home, key, now.put, had.given, coalesce(now.i, had.i) as place from now full join had using (home, key))
    select coalesce(fv_move.markup_here(handin, key), fv_move.slot('markup', home::text, key)), p_class, handin, file,
           coalesce(k.put, k.given) || jsonb_build_object('place', place),
           k.given || jsonb_build_object('place', place), case when k.given is not null then given_at end,
           case when k.put is null then coalesce(working_at, given_at) end, fv_move.turn(p_class)
      from mark k join page using (home)
     where not exists (select 1 from fv_move.known n where n.class_id = p_class and n.thing = 'markup' and n.id = fv_move.slot('markup', home::text, key))
    union all
    -- A comment at a moment is seen as soon as the grade is the student's, so it is given when that is.
    select coalesce(fv_move.markup_here(s.id, c.m->>'id'), fv_move.slot('markup', s.id::text, c.m->>'id')), p_class, s.id, null, p.put, case when g.is_given then p.put end,
           case when g.is_given then r.updated_at end, null, fv_move.turn(p_class)
      from public.recording_comments r join public.submission s on s.id = r.submission_id
     cross join lateral jsonb_array_elements(r.comments) with ordinality c (m, i)
     cross join lateral (select jsonb_build_object('at', c.m->'at', 'text', c.m->'text', 'place', c.i)
               || case when c.m->>'crit' is not null then jsonb_build_object('criterion', c.m->'crit') else '{}' end
               || case when left(c.m->>'id', 3) = 'mk-' then '{"isMark": true}' else '{}'::jsonb end as put) p
     cross join lateral (select not public._grade_return_holds(s.enrollment_id)
               or exists (select 1 from public.grade_return x where x.enrollment_id = s.enrollment_id and x.assessment_id = s.assessment_id
                             and x.returned_at is not null) as is_given) g
     where s.course_id = p_class and s.state = 'sent' and exists (select 1 from fv.handin h where h.id = s.id)
       and not exists (select 1 from fv_move.known n where n.class_id = p_class and n.thing = 'markup' and n.id = fv_move.slot('markup', s.id::text, c.m->>'id'))
        on conflict do nothing;
$$;

-- What students are in the middle of: writing, recordings, and the groups they made.
create or replace function fv_move.under_way(p_class uuid) returns void
language sql set search_path = '' as $$
    insert into fv.draft (student_id, assessment_id, class_id, body, chars, rev, saved_at)
    select enrollment_id, assessment_id, course_id, body, chars, rev, saved_at from public.writing_draft where course_id = p_class
       -- One there when both sides were last the same, and not here now, was handed in.
       and saved_at > fv_move.same_at(p_class)
        on conflict do nothing;

    insert into fv.recording_part (id, class_id, student_id, assessment_id, request_id, position, name, ms, keep, peaks, speakers, type,
                                   bytes, sha256, plays, created_at, updated_at, arrived_at, gone_at)
    select id, course_id, enrollment_id, assessment_id, request_id, position, name, ms, keep, peaks, speakers, mime,
           coalesce(bytes, declared_bytes), sha256, file_id, created_at, updated_at, ready_at, removed_at
      from public.recording_part p where course_id = p_class and status = 'ready'
       and not exists (select 1 from fv_move.forgotten f where f.thing = 'recording_part' and f.id = p.id)
       and (removed_at is not null or file_id is not null or exists (select 1 from fv_move.stored s where (s.bucket, s.path) = ('student-audio', p.path)))
        on conflict do nothing;

    insert into fv.take (id, class_id, student_id, assessment_id, type, device, lengths, named, named_at, started_at)
    select id, course_id, enrollment_id, assessment_id, mime, device_hash, piece_ms, links_to, links_at, started_at
      from public.recording_take where course_id = p_class and device_hash is not null and started_at > fv_move.same_at(p_class)
        on conflict do nothing;

    insert into fv.team (id, class_id, assessment_id, code, started_by, members, needs_ok, asked_at, answer, created_at, gone_at, number)
    select t.id, t.course_id, t.assessment_id, t.code, t.started_by,
           (select coalesce(jsonb_agg(jsonb_build_object('student', m.enrollment_id, 'joined', m.joined_at, 'left', m.left_at,
                                                         'by', m.removed_by) order by m.joined_at, m.id), '[]')
              from public.assessment_team_member m where m.team_id = t.id),
           a.self_groups = 'ok' or t.answered_at is not null, t.asked_at,
           case when t.state in ('ok', 'no', 'changed') and (t.answered_at is not null or t.state <> 'ok')
                then jsonb_build_object('said', t.state, 'of', t.asked_at) end,
           t.created_at, case when t.state = 'ended' then coalesce(t.answered_at, t.asked_at) end, fv_move.turn(p_class)
      from public.assessment_team t join public.assessment a on a.id = t.assessment_id where t.course_id = p_class
        on conflict do nothing;
$$;
