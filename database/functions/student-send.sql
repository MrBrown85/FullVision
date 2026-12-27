-- Starting to send work: its files are named and may go up. Nothing is handed in until all of them have
-- (functions/student-sent.sql).
-- What is in for a student on a piece of work, the newest version. No row: nothing.
create function fv.handed_in(p_student uuid, p_assessment uuid) returns setof fv.handin
language sql stable set search_path = '' as $$
    select h.* from fv.handin h
     where h.student_id = p_student and h.assessment_id = p_assessment and h.gone_at is null order by h.version desc limit 1
$$;

-- Whether the teacher has begun to mark it: something was given back, or is waiting to be. From then it can't be changed.
create function fv.is_begun(p_student uuid, p_assessment uuid) returns boolean
language sql stable set search_path = '' as $$
    select exists (select 1 from fv.mark_return g where g.student_id = p_student and g.assessment_id = p_assessment and g.given is not null)
        or fv.mark_copy(p_student, p_assessment) is not null
        or exists (select 1 from fv.markup m join fv.handin h on h.id = m.handin_id and h.gone_at is null
                    where h.student_id = p_student and h.assessment_id = p_assessment and m.gone_at is null)
$$;

create function fv.is_revising(p_student uuid, p_assessment uuid) returns boolean
language sql stable set search_path = '' as $$
    select coalesce(fv.revision_of(p_student, p_assessment)->>'state' <> 'returned', false)
$$;

create function fv.sends_expired(p_class uuid) returns void
language sql set search_path = '' as $$
    delete from fv.sending where class_id = p_class and started_at < now() - interval '2 hours';
    delete from fv.original_upload where class_id = p_class and started_at < now() - interval '2 hours';
$$;

create function fv.class_lock(p_class uuid) returns void
language plpgsql set search_path = '' as $$
begin
    insert into fv.class_log (class_id) values (p_class) on conflict do nothing;
    perform 1 from fv.class_log where class_id = p_class for update;
end;
$$;

-- The pages a send says it will bring, as the page writes them: { width, height, bytes, thumb_bytes, from }. Raises on
-- anything else, which is the page's mistake and no student's.
create function fv.pages_checked(p_pages jsonb) returns void
language plpgsql immutable set search_path = '' as $$
begin
    if jsonb_typeof(p_pages) is distinct from 'array' or jsonb_array_length(p_pages) not between 1 and 30 or exists (
        select 1 from jsonb_array_elements(p_pages) p
          left join lateral (values ('width', 20000), ('height', 20000), ('bytes', 2097152), ('thumb_bytes', 2097152)) k (name, most)
            on p ? k.name and p->k.name <> 'null'
         where jsonb_typeof(p) <> 'object' or coalesce(p->>'from', 'pdf') not in ('photo', 'pdf', 'word')
            or k.name is not null and case when p->>k.name ~ '^[0-9]{1,7}$' then (p->>k.name)::integer not between 1 and k.most
                                           else true end) then
        raise exception 'not 1 to 30 pages' using errcode = '22023';
    end if;
end;
$$;

-- Whether it brings a kind of work the piece doesn't take. A page made from a Word file goes by writing's rule.
create function fv.is_kind_off(p_takes text[], p_pages jsonb, p_has_writing boolean) returns boolean
language sql immutable set search_path = '' as $$
    select p_has_writing and 'writing' <> all (p_takes) or exists (
        select 1 from jsonb_array_elements(p_pages) p
         where not (case p->>'from' when 'photo' then 'photos' = any (p_takes) when 'pdf' then 'files' = any (p_takes)
                                    when 'word' then 'writing' = any (p_takes) else p_takes && array['photos', 'files'] end))
$$;

create function fv.is_class_full(p_class uuid, p_pages integer, p_bytes bigint) returns boolean
language sql stable set search_path = '' as $$
    select a.n + b.n + p_pages > 10000 or a.bytes + b.bytes + p_bytes > 5368709120
      from (select count(*) as n, coalesce(sum(bytes + coalesce(small_bytes, 0)), 0) as bytes from fv.file
             where class_id = p_class and gone_at is null) a,
           (select count(*) as n, coalesce(sum(bytes + coalesce(small_bytes, 0)), 0) as bytes from fv.sending_file
             where class_id = p_class) b
$$;

create function fv.sending_seen(p_sending uuid) returns jsonb
language sql stable set search_path = '' as $$
    select coalesce(jsonb_agg(jsonb_build_object(
               'file_id', f.id, 'page', f.position,
               'path', fv.page_name(s.class_id, s.assessment_id, s.student_id, s.id, f.id, false),
               'thumb_path', fv.page_name(s.class_id, s.assessment_id, s.student_id, s.id, f.id, true)) order by f.position), '[]')
      from fv.sending s join fv.sending_file f on f.sending_id = s.id and f.kind = 'page' where s.id = p_sending
$$;

-- How a start is answered, the first time and every time it is asked again.
create function fv.start_answered(p fv.sending, p_again boolean) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object('ok', true, 'replayed', p_again, 'submission_id', p.id, 'state', 'sending', 'version', p.version,
                              'bucket', 'student-photos', 'late', p.is_late, 'finish_by', p.started_at + interval '2 hours',
                              'files', fv.sending_seen(p.id))
$$;

-- What a start is asked, whichever way the work is sent. draft_rev: with the writing saved as that. document: the ending of a
-- file sent as it is, and its size.
create type fv.start as (kind text, pages jsonb, note text, plan text, request uuid, draft_rev integer, document text, bytes bigint);

-- Why this student can't send it that way now, or null. For a piece as it is, before anything is made.
create function fv.start_refused(p_visit fv.visit, p fv.assessment, p_start fv.start) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
    _w      fv.window := fv.work_window(p, p_visit.today);
    _in     fv.handin;
    _r      jsonb;
    _theirs integer;
begin
    if p_start.kind = 'revision' then
        if fv.is_taken_back(p_visit.student, p.id) then return fv.no('not_returned'); end if;
        _r := fv.revision_of(p_visit.student, p.id);
        return case when coalesce(_r->>'state', 'returned') = 'returned' then fv.no('no_revision')
                    when _r->>'state' = 'grading' then fv.no('grading_started') end;
    end if;
    if not _w.is_open then return fv.no('work_closed', jsonb_build_object('closed_on', _w.closes)); end if;
    select * into _in from fv.handed_in(p_visit.student, p.id);
    if _in.id is null then return case when p_start.kind = 'replace' then fv.no('nothing_sent') end; end if;
    -- What the teacher handed in for them is not the end of it: their own pages join it.
    if p_start.kind = 'new' and (_in.by_student or _in.on_paper or fv.is_revising(p_visit.student, p.id)) then
        return fv.no('already_sent');
    end if;
    if p_start.kind = 'replace' and not _in.by_student then return fv.no('cannot_change'); end if;
    if fv.is_begun(p_visit.student, p.id) then return fv.no('grading_started'); end if;
    _theirs := fv.teachers_pages(_in.id);
    if _theirs + jsonb_array_length(p_start.pages) > 30 then
        return fv.no('too_many_pages', jsonb_build_object('room', greatest(30 - _theirs, 0)));
    end if;
    return null;
end;
$$;

create function fv.teachers_pages(p_handin uuid) returns integer
language sql stable set search_path = '' as $$
    select count(*)::integer from fv.file where handin_id = p_handin and kind = 'page' and gone_at is null and not by_student
$$;

create function fv.send_start(p_session text, p_student uuid, p_work uuid, p_start fv.start) returns jsonb
language plpgsql set search_path = '' as $$
declare
    _v          fv.visit;
    _a          fv.assessment;
    _s          fv.sending;
    _d          fv.draft;
    _in         fv.handin;
    _no         jsonb;
    _is_expired boolean;
begin
    if p_start.request is null or p_work is null or char_length(p_start.note) > 1000
       or coalesce(p_start.plan, 'no') not in ('yes', 'partly', 'no') then
        raise exception 'not a send' using errcode = '22023';
    end if;
    -- With writing, or a document sent as it is, there may be no pages.
    if num_nonnulls(p_start.draft_rev, p_start.document) = 0 or p_start.pages is distinct from '[]' then
        perform fv.pages_checked(p_start.pages);
    end if;
    _v := fv.visit_of(p_session, p_student, true);
    if _v.error is not null then return fv.no(_v.error); end if;
    perform fv.class_lock(_v.class);
    _is_expired := exists (select 1 from fv.sending where student_id = p_student and assessment_id = p_work
                              and request_id = p_start.request and started_at < now() - interval '2 hours');
    perform fv.sends_expired(_v.class);
    if not (select send_work from fv.class where id = _v.class) then return fv.no('send_off'); end if;
    -- A revision was asked for, so its piece is on the page, whatever its dates are now.
    select * into _a from fv.assessment a where a.id = p_work and a.class_id = _v.class and a.gone_at is null
       and (p_start.kind = 'revision' or fv.is_listed(a, p_student, _v.today));
    if _a.id is null then return fv.no('not_found'); end if;
    if _a.takes = '{}' then return fv.no('not_taking_work'); end if;
    if _is_expired then return fv.no('expired'); end if;
    select * into _s from fv.sending where student_id = p_student and assessment_id = _a.id and request_id = p_start.request;
    if _s.id is not null then return fv.start_answered(_s, true); end if;
    select * into _in from fv.handin where student_id = p_student and assessment_id = _a.id and request_id = p_start.request and gone_at is null;
    if _in.id is not null then
        return jsonb_build_object('ok', true, 'replayed', true, 'submission_id', _in.id, 'state', 'sent', 'version', _in.version,
                                  'bucket', 'student-photos', 'late', _in.is_late, 'finish_by', null, 'files', '[]'::jsonb);
    end if;

    _no := fv.start_refused(_v, _a, p_start);
    if _no is not null then return _no; end if;
    if fv.is_kind_off(_a.takes, p_start.pages, p_start.draft_rev is not null) then return fv.no('kind_off'); end if;
    if p_start.draft_rev is not null then
        select * into _d from fv.draft where student_id = p_student and assessment_id = _a.id for update;
        if _d.rev is distinct from p_start.draft_rev then return fv.no('draft_changed', jsonb_build_object('rev', _d.rev)); end if;
        if _d.chars = 0 then return fv.no('no_writing'); end if;
    end if;
    -- One of theirs that was never finished goes.
    if p_start.document is null then
        _no := fv.card_may(_v.card, 'send', 20);
        if _no is not null then return _no; end if;
        delete from fv.sending where student_id = p_student and assessment_id = _a.id;
        if fv.is_class_full(_v.class, jsonb_array_length(p_start.pages), (
               select coalesce(sum(coalesce((p->>'bytes')::bigint, 2097152) + coalesce((p->>'thumb_bytes')::bigint, 2097152)), 0)::bigint
                 from jsonb_array_elements(p_start.pages) p)) then
            return fv.no('class_full');
        end if;
    else
        _no := coalesce(fv.document_room(_v, _a.id, p_start.bytes), fv.card_may(_v.card, 'send', 20));
        if _no is not null then return _no; end if;
        delete from fv.sending where student_id = p_student and assessment_id = _a.id;
    end if;
    return fv.start_made(_v, _a, p_start, _d);
end;
$$;

-- Room for one more document sent as it is. This student may have one on its way, and 200 MB of them; the class 2 GB.
create function fv.document_room(p_visit fv.visit, p_work uuid, p_bytes bigint) returns jsonb
language sql stable set search_path = '' as $$
    with kept as (
        select h.student_id, f.bytes, false as is_coming from fv.file f join fv.handin h on h.id = f.handin_id
         where f.class_id = p_visit.class and f.kind = 'original' and f.gone_at is null
           and fv.document_ending(f.type) is distinct from 'docx'
        union all
        select s.student_id, f.bytes, true from fv.sending_file f join fv.sending s on s.id = f.sending_id
         where f.class_id = p_visit.class and f.kind = 'original' and not (s.student_id = p_visit.student and s.assessment_id = p_work))
    select case when bool_or(is_coming and student_id = p_visit.student) then fv.no('one_at_a_time')
                when coalesce(sum(bytes) filter (where student_id = p_visit.student), 0) + p_bytes > 209715200 then fv.no('student_full')
                when coalesce(sum(bytes), 0) + p_bytes > 2147483648 then fv.no('class_full') end from kept
$$;

create function fv.start_made(p_visit fv.visit, p fv.assessment, p_start fv.start, p_draft fv.draft) returns jsonb
language plpgsql set search_path = '' as $$
declare
    _s fv.sending;
    _r jsonb := case when p_start.kind = 'revision' then fv.revision_of(p_visit.student, p.id) end;
begin
    insert into fv.sending (id, class_id, student_id, assessment_id, request_id, kind, version, replaces_id, note, followed_plan,
                            is_late, writing, writing_rev)
    values (gen_random_uuid(), p_visit.class, p_visit.student, p.id, p_start.request, p_start.kind,
            case when _r is null then 1 else fv.next_version(p_visit.student, p.id, _r) end,
            case when p_start.kind = 'replace' then (select id from fv.handed_in(p_visit.student, p.id)) end,
            nullif(btrim(p_start.note), ''), p_start.plan,
            case when _r is null then (fv.work_window(p, p_visit.today)).is_late
                 else coalesce(p_visit.today > (_r->>'reviseBy')::date, false) end, p_draft.body, p_draft.rev)
    returning * into _s;
    insert into fv.sending_file (id, class_id, sending_id, position, kind, type, width, height, bytes, small_bytes)
    select gen_random_uuid(), _s.class_id, _s.id, n, 'page', 'image/jpeg', (e->>'width')::integer, (e->>'height')::integer,
           coalesce((e->>'bytes')::bigint, 2097152), coalesce((e->>'thumb_bytes')::integer, 2097152)
      from jsonb_array_elements(p_start.pages) with ordinality x (e, n);
    if p_start.document is not null then
        insert into fv.sending_file (id, class_id, sending_id, position, kind, type, bytes)
        values (gen_random_uuid(), _s.class_id, _s.id, 0, 'original', fv.document_type(p_start.document), p_start.bytes);
    end if;
    return fv.start_answered(_s, false);
end;
$$;

-- The revision's number: the one in, which it takes the place of, or the next.
create function fv.next_version(p_student uuid, p_assessment uuid, p_revision jsonb) returns smallint
language sql stable set search_path = '' as $$
    select coalesce((p_revision->>'inVersion')::smallint, (select version + 1 from fv.handed_in(p_student, p_assessment)),
                    (p_revision->>'version')::integer + 1)::smallint
$$;

create function student_submit.send_start(p_session text, p_student uuid, p_work uuid, p_pages jsonb, p_note text, p_plan text,
                                          p_request uuid, p_address text) returns jsonb
language sql security definer set search_path = '' as $$
    select fv.send_start(p_session, p_student, p_work, row ('new', p_pages, p_note, p_plan, p_request, null, null, null)::fv.start) - 'version'
$$;

create function student_submit.replace(p_session text, p_student uuid, p_work uuid, p_pages jsonb, p_note text, p_plan text,
                                       p_request uuid, p_address text) returns jsonb
language sql security definer set search_path = '' as $$
    select fv.send_start(p_session, p_student, p_work, row ('replace', p_pages, p_note, p_plan, p_request, null, null, null)::fv.start) - 'version'
$$;

create function student_submit.revision_start(p_session text, p_student uuid, p_work uuid, p_pages jsonb, p_note text,
                                              p_request uuid, p_address text) returns jsonb
language sql security definer set search_path = '' as $$
    select fv.send_start(p_session, p_student, p_work, row ('revision', p_pages, p_note, null, p_request, null, null, null)::fv.start)
$$;

-- What the page's server reads the files of, before a finish. Twenty finishes an hour, of every kind together.
create function student_submit.send_paths(p_session text, p_student uuid, p_sending uuid, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _v  fv.visit := fv.visit_of(p_session, p_student, true);
    _s  fv.sending;
    _no jsonb;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    select * into _s from fv.sending where id = p_sending and student_id = p_student;
    if _s.id is null then return fv.no('not_found'); end if;
    if _s.started_at < now() - interval '2 hours' then return fv.no('expired'); end if;
    _no := fv.card_may(_v.card, 'finish', 20);
    if _no is not null then return _no; end if;
    return jsonb_build_object('ok', true, 'submission_id', _s.id, 'assessment_id', _s.assessment_id, 'version', _s.version,
                              'finish_by', _s.started_at + interval '2 hours', 'bucket', 'student-photos',
                              'files', fv.sending_seen(_s.id));
end;
$$;

grant execute on function student_submit.send_start(text, uuid, uuid, jsonb, text, text, uuid, text),
    student_submit.replace(text, uuid, uuid, jsonb, text, text, uuid, text),
    student_submit.revision_start(text, uuid, uuid, jsonb, text, uuid, text),
    student_submit.send_paths(text, uuid, uuid, text) to fv_student_submit;
