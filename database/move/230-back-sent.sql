-- What was handed in and is stored. A file the new side has and today's place doesn't is listed in fv_move.to_send.
create or replace function fv_move.sends(p_class uuid, p_bucket text, p_path text, p_name text, p_bytes bigint, p_sha256 text) returns void
language sql set search_path = '' as $$
    insert into fv_move.to_send (bucket, path, name, class_id) values (p_bucket, p_path, p_class || '/' || p_name, p_class) on conflict do nothing;
    insert into fv_move.stored (bucket, path, bytes, sha256) values (p_bucket, p_path, p_bytes, p_sha256) on conflict do nothing;
$$;

-- Which file a name in the bucket "work" is, <class>/<id> or its small copy.
create or replace function fv_move.file_of(p_name text) returns uuid
language sql immutable set search_path = '' as $$ select substr(p_name, 38, 36)::uuid $$;

-- For the storage key alone: what is still to be copied back for a class.
create or replace function public.move_files_back(p_class uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
    select coalesce(jsonb_agg(jsonb_build_object('bucket', t.bucket, 'path', t.path, 'name', t.name)), '[]') from fv_move.to_send t
     where t.class_id = p_class and fv.file_is_used(fv_move.file_of(t.name))   -- one deleted may still be in storage a while
       and exists (select 1 from storage.objects o where o.bucket_id = 'work' and o.name = t.name)
       and not exists (select 1 from storage.objects o where (o.bucket_id, o.name) = (t.bucket, t.path))
$$;
revoke all on function public.move_files_back(uuid) from public, anon, authenticated;
grant execute on function public.move_files_back(uuid) to service_role;

create or replace function fv_move.ending_of(p_type text) returns text
language sql immutable set search_path = '' as $$
    select e from unnest(array['docx', 'doc', 'pages', 'pptx', 'ppt', 'xlsx', 'xls', 'key', 'numbers', 'pdf', 'html', 'txt', 'epub', 'jpg', 'webp']) e where fv_move.type_of('.' || e) = p_type limit 1
$$;

create or replace function fv_move.back_handins(p_class uuid) returns void
language plpgsql set search_path = '' as $$
begin
    perform fv_move.put_back('public.submission', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select h.id, h.class_id as course_id, h.assessment_id, h.student_id as enrollment_id, h.version, 'sent' as state, 'new' as intent,
               case when h.by_student then 'student' else 'teacher' end as sent_by, h.on_paper, fv_move.or_was(h.note, s.note) as note, h.followed_plan, h.is_late,
               h.request_id, h.created_at as sent_at
          from fv.handin h left join public.submission s on s.id = h.id where h.class_id = p_class and h.gone_at is null) r));
    perform fv_move.put_back('public.submission_link', 'submission_id', (select jsonb_agg(to_jsonb(r)) from (
        select id as submission_id, class_id as course_id, link->'url' as url, link->'by' as sent_by, link->'request' as request_id, link->'at' as added_at
          from fv.handin where class_id = p_class and gone_at is null and link is not null) r));
    perform fv_move.put_back('public.submission_writing', 'submission_id', (select jsonb_agg(to_jsonb(r)) from (
        select id as submission_id, writing as body, public._writing_plain(writing) as plain, length(public._writing_plain(writing)) as chars
          from fv.handin where class_id = p_class and gone_at is null and writing is not null) r));
    perform fv_move.put_back('public.submission_recording', 'submission_id', (select jsonb_agg(to_jsonb(r)) from (
        select h.id as submission_id, h.class_id as course_id, h.recording->'ms' as ms, h.recording->'by' as sent_by, h.recording->'at' as sent_at,
               h.recording->'isLate' as is_late, h.recording->'request' as request_id, h.recording->'transcript' as transcript,
               (select jsonb_agg(jsonb_build_object('id', f.audio->'part', 'name', f.audio->'name', 'by', f.audio->'by', 'speakers', f.audio->'speakers', 'ms', f.audio->'ms',
                                                    'keep', f.audio->'keep', 'mime', f.type, 'bytes', f.bytes) order by f.position)
                  from fv.file f where f.handin_id = h.id and f.kind = 'audio' and f.gone_at is null) as parts
          from fv.handin h where h.class_id = p_class and h.gone_at is null and h.recording is not null) r));
    perform fv_move.put_back('public.recording_transcript', 'submission_id', (select jsonb_agg(jsonb_build_object('submission_id', id, 'transcript', transcript))
                                                                               from fv.handin where class_id = p_class and gone_at is null and transcript is not null));

    -- Its pages. Those that change places step aside first.
    delete from public.submission_file t using fv.file f where f.id = t.id and f.class_id = p_class and f.gone_at is not null;
    update public.submission_file t set page = t.page + 10000 from fv.file f where f.id = t.id and f.class_id = p_class and f.kind = 'page' and f.position <> t.page;
    perform fv_move.put_back('public.submission_file', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select f.id, f.handin_id as submission_id, f.position as page, x.path, left(x.path, -4) || '-thumb.jpg' as thumb_path, f.bytes, coalesce(f.small_bytes, t.thumb_bytes) as thumb_bytes,
               f.width, f.height, f.sha256, f.rotation, case when f.by_student then 'student' else 'teacher' end as added_by,
               coalesce(t.declared_bytes, f.bytes) as declared_bytes, coalesce(t.declared_thumb_bytes, f.small_bytes, 1) as declared_thumb_bytes, coalesce(t.link_dies_at, f.arrived_at, now()) as link_dies_at
          from fv.file f join fv.handin h on h.id = f.handin_id and h.gone_at is null left join public.submission_file t on t.id = f.id
         cross join lateral (select coalesce(t.path, concat_ws('/', p_class, h.assessment_id, h.student_id, h.id, f.id) || '.jpg') as path) x
         where f.class_id = p_class and f.kind = 'page' and f.gone_at is null) r));
    perform fv_move.put_back('public.submission_original', 'submission_id', (select jsonb_agg(to_jsonb(r)) from (
        select distinct on (h.id) h.id as submission_id, h.class_id as course_id, coalesce(t.path, concat_ws('/', p_class, h.id) || '.' || fv_move.ending_of(f.type)) as path, 'ready' as status, f.bytes, f.sha256,
               case when f.by_student then 'student' else 'teacher' end as added_by, f.arrived_at as ready_at
          from fv.file f join fv.handin h on h.id = f.handin_id and h.gone_at is null left join public.submission_original t on t.submission_id = h.id
         where f.class_id = p_class and f.kind = 'original' and f.gone_at is null order by h.id, f.arrived_at desc) r));
    perform fv_move.sends(p_class, 'student-photos', t.path, f.id::text, f.bytes, f.sha256),
            fv_move.sends(p_class, 'student-photos', t.thumb_path, f.id || '-small', coalesce(f.small_bytes, 1), null)
       from fv.file f join public.submission_file t on t.id = f.id where f.class_id = p_class and f.arrived_at is not null;
    perform fv_move.sends(p_class, 'work-originals', t.path, f.id::text, f.bytes, f.sha256)
       from fv.file f join public.submission_original t on t.submission_id = f.handin_id where f.class_id = p_class and f.kind = 'original' and f.gone_at is null;
    perform fv_move.sends(p_class, 'student-audio', concat_ws('/', p_class, h.assessment_id, f.audio->>'by', coalesce(r.file_id::text, f.audio->>'part')), coalesce(f.stored_as, f.id)::text, f.bytes, f.sha256)
       from fv.file f join fv.handin h on h.id = f.handin_id left join public.recording_part r on r.id::text = f.audio->>'part'
      where f.class_id = p_class and f.kind = 'audio' and f.gone_at is null and f.arrived_at is not null;
end;
$$;

-- The files on the work itself, and a quiz's pictures. Today takes five kinds of handout; another kind stays on the new side.
create or replace function fv_move.back_handouts(p_class uuid) returns void
language plpgsql set search_path = '' as $$
begin
    delete from public.assessment_resource t using fv.file f where f.id = t.id and f.class_id = p_class and f.gone_at is not null;
    delete from public.quiz_picture t using fv.file f where f.id = t.id and f.class_id = p_class and f.gone_at is not null;
    perform fv_move.put_back('public.assessment_resource', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select f.id, f.assessment_id, f.class_id as course_id, x.kind, coalesce(nullif(btrim(f.title), ''), 'Handout') as title, f.url, 'ready' as status, f.position,
               case when x.kind <> 'link' and f.type is not null then f.bytes end as bytes,
               case when x.kind = 'pdf' then case when f.type is not null then 'ready' else nullif(t.original_status, 'ready') end end as original_status,
               case when x.kind = 'pdf' then coalesce(t.original_started_at, case when f.type is not null then coalesce(f.arrived_at, now()) end) end as original_started_at,
               case when x.kind = 'pdf' then coalesce(nullif((select count(*) from fv.file p where p.part_of = f.id and p.gone_at is null), 0), t.page_count, 1) end as page_count
          from fv.file f left join public.assessment_resource t on t.id = f.id
         cross join lateral (select case when f.kind = 'link' then 'link' when f.type is null then t.kind else fv_move.ending_of(f.type) end as kind) x
         where f.class_id = p_class and f.kind in ('handout', 'link') and f.gone_at is null and x.kind in ('pdf', 'link', 'html', 'txt', 'epub')) r));
    perform fv_move.put_back('public.quiz_picture', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select id, assessment_id, class_id as course_id, coalesce(title, '') as description, type as mime, bytes, 'ready' as status
          from fv.file where class_id = p_class and kind = 'picture' and gone_at is null) r));
    perform fv_move.sends(p_class, 'handout-files', p_class || '/' || f.id || '.' || t.kind, f.id::text, f.bytes, f.sha256)
       from fv.file f join public.assessment_resource t on t.id = f.id where f.class_id = p_class and t.kind <> 'link' and f.arrived_at is not null and f.type is not null;
    perform fv_move.sends(p_class, 'student-photos', concat_ws('/', p_class, 'handouts', f.part_of, f.position) || '.jpg', f.id::text, f.bytes, f.sha256)
       from fv.file f where f.class_id = p_class and f.part_of is not null and f.arrived_at is not null and f.gone_at is null;
    perform fv_move.sends(p_class, 'quiz-pictures', concat_ws('/', p_class, f.assessment_id, f.id) || case f.type when 'image/webp' then '.webp' else '.jpg' end, f.id::text, f.bytes, f.sha256)
       from fv.file f where f.class_id = p_class and f.kind = 'picture' and f.arrived_at is not null and f.gone_at is null;
end;
$$;

-- The teacher's marks on a page, on writing, and at a moment of a recording: each kept together again.
create or replace function fv_move.back_markups(p_class uuid) returns void
language plpgsql set search_path = '' as $$
declare
    _count bigint;
begin
    with had as (  -- the short name each went by
        select f.id as home, m->>'id' as name from public.markup k join public.submission_file f on f.id = k.file_id
         cross join lateral jsonb_array_elements(coalesce(k.working->'marks', '[]') || coalesce(k.given->'marks', '[]')) m where k.course_id = p_class and m ? 'id'
        union select c.submission_id, m->>'id' from public.writing_comments c join public.submission s on s.id = c.submission_id
         cross join lateral jsonb_array_elements(coalesce(c.working->'comments', '[]') || coalesce(c.given->'comments', '[]')) m where s.course_id = p_class and m ? 'id'),
    by_id as (select fv_move.slot('markup', home::text, name) as id, name from had),
    m as (
        select k.*, coalesce(k.file_id, k.handin_id) as home, coalesce(b.name, k.id::text) as name from fv.markup k left join by_id b on b.id = k.id
          join fv.handin h on h.id = k.handin_id and h.gone_at is null where k.class_id = p_class and not (k.file_id is null and coalesce(k.put, k.given) ? 'at')),
    all_ as (
        select home, handin_id, file_id,
               coalesce(jsonb_agg((put - 'place') || jsonb_build_object('id', name) order by (put->>'place')::numeric, id) filter (where gone_at is null), '[]') as working,
               jsonb_agg((given - 'place') || jsonb_build_object('id', name) order by (given->>'place')::numeric, id) filter (where given is not null) as given, max(given_at) as given_at
          from m group by 1, 2, 3),
    page as (
        select a.file_id, h.class_id as course_id, h.assessment_id, h.student_id as enrollment_id, x.working, x.given, x.rev as working_rev,
               case when x.given is not null then case when x.given = x.working then x.rev else coalesce(o.given_rev, 0) end end as given_rev,
               case when x.given is not null then coalesce(a.given_at, o.given_at, now()) end as given_at
          from all_ a join fv.handin h on h.id = a.handin_id left join public.markup o on o.file_id = a.file_id
         cross join lateral (select jsonb_build_object('v', 1, 'marks', a.working) as working, case when a.given is not null then jsonb_build_object('v', 1, 'marks', a.given) end as given) y
         cross join lateral (select case when fv_move.nameless(o.working) = fv_move.nameless(y.working) then o.working else y.working end as working,
                                    case when fv_move.nameless(o.given) = fv_move.nameless(y.given) then o.given else y.given end as given,
                                    coalesce(o.working_rev, 0) + case when fv_move.nameless(o.working) = fv_move.nameless(y.working) then 0 else 1 end as rev) x
         where a.file_id is not null),
    words as (
        select a.handin_id as submission_id, x.working, x.given, x.rev as working_rev,
               case when x.given is not null then case when x.given = x.working then x.rev else coalesce(o.given_rev, 0) end end as given_rev,
               case when x.given is not null then coalesce(a.given_at, o.given_at, now()) end as given_at
          from all_ a left join public.writing_comments o on o.submission_id = a.handin_id
         cross join lateral (select jsonb_build_object('comments', a.working) as working, case when a.given is not null then jsonb_build_object('comments', a.given) end as given) y
         cross join lateral (select y.working, y.given, coalesce(o.working_rev, 0) + case when o.working = y.working then 0 else 1 end as rev) x
         where a.file_id is null)
    select fv_move.put_back('public.markup', 'file_id', (select jsonb_agg(to_jsonb(page)) from page))
         + fv_move.put_back('public.writing_comments', 'submission_id', (select jsonb_agg(to_jsonb(words)) from words)) into strict _count;
    perform fv_move.put_back('public.recording_comments', 'submission_id', (select jsonb_agg(to_jsonb(r)) from (
        select k.handin_id as submission_id, max(o.updated_at) as updated_at, coalesce(max(o.rev), 0) as rev, coalesce(jsonb_agg(jsonb_build_object(
                   'id', coalesce(b.name, case when k.put ? 'isMark' then 'mk-' else '' end || k.id), 'at', k.put->'at', 'crit', k.put->'criterion', 'text', k.put->'text')
                   order by (k.put->>'place')::numeric, k.id) filter (where k.gone_at is null), '[]') as comments
          from fv.markup k join fv.handin h on h.id = k.handin_id and h.gone_at is null left join public.recording_comments o on o.submission_id = h.id
          left join lateral (select m->>'id' as name from jsonb_array_elements(o.comments) m where fv_move.slot('markup', h.id::text, m->>'id') = k.id limit 1) b on true
         where k.class_id = p_class and k.file_id is null and coalesce(k.put, k.given) ? 'at' group by k.handin_id) r));
end;
$$;

create or replace function fv_move.nameless(p jsonb) returns jsonb
language sql immutable set search_path = '' as $$ select jsonb_agg(m - 'id' order by i) from jsonb_array_elements(p->'marks') with ordinality x (m, i) $$;
