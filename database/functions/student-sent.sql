-- Handing work in, once every file of it is stored.

-- A student's own write is a change too, with a number the devices hear of it by, so whatever a teacher does to the same work
-- before or after falls into place beside it, and no Undo of theirs takes it back.
create function fv.student_change(p_visit fv.visit) returns fv.change
language plpgsql set search_path = '' as $$
declare
    _c fv.change;
begin
    insert into fv.change (id, class_id, number, device_id, made_by, made_at, outcome)
    values (gen_random_uuid(), p_visit.class, fv.class_turn(p_visit.class), p_visit.session, p_visit.student, clock_timestamp(), '{}')
    returning * into _c;
    return _c;
end;
$$;

create function fv.put_edit(p_thing text, p_id uuid, p_part text, p_put jsonb) returns jsonb
language sql immutable set search_path = '' as $$
    select jsonb_build_object('thing', p_thing, 'id', p_id, 'part', p_part, 'put', p_put)
$$;

-- Which of a send's files, as { file_id, sha256 }, aren't stored yet, and which aren't what it said it would bring.
create function fv.files_stored(p_sending uuid, p_files jsonb) returns table (missing jsonb, bad jsonb)
language sql stable set search_path = '' as $$
    select coalesce(jsonb_agg(f.id order by x.n) filter (where o.size is null or t.size is null), '[]'),
           coalesce(jsonb_agg(f.id order by x.n) filter (where o.size > f.bytes or t.size > f.small_bytes
                                                            or o.type <> 'image/jpeg' or t.type <> 'image/jpeg'), '[]')
      from jsonb_array_elements(p_files) with ordinality x (e, n)
      join fv.sending_file f on f.id = (x.e->>'file_id')::uuid and f.sending_id = p_sending
      left join lateral fv.stored_file(f.class_id || '/' || f.id) o on true
      left join lateral fv.stored_file(f.class_id || '/' || f.id || '-small') t on true
$$;

-- Raises unless they are files of this send, each named once with its fingerprint.
create function fv.files_checked(p_sending uuid, p_files jsonb) returns void
language plpgsql stable set search_path = '' as $$
begin
    if jsonb_typeof(p_files) is distinct from 'array' or jsonb_array_length(p_files) > 30
       or jsonb_array_length(p_files) = 0 and not exists (
           select 1 from fv.sending s where s.id = p_sending
              and (s.writing is not null or exists (select 1 from fv.sending_file f where f.sending_id = s.id and f.sha256 is not null)))
       or (select count(distinct lower(e->>'file_id')) from jsonb_array_elements(p_files) e) <> jsonb_array_length(p_files)
       or exists (select 1 from jsonb_array_elements(p_files) e
                   where coalesce(e->>'sha256', '') !~ '^[0-9a-f]{64}$' or not pg_input_is_valid(e->>'file_id', 'uuid')
                      or not exists (select 1 from fv.sending_file f
                                      where f.sending_id = p_sending and f.id = (e->>'file_id')::uuid and f.kind = 'page')) then
        raise exception 'not the files of this send' using errcode = '22023';
    end if;
end;
$$;

create function fv.sent_answered(p_handin uuid, p_again boolean) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object('ok', true, 'replayed', p_again, 'submission_id', h.id, 'version', h.version, 'sent_at', h.created_at,
                              'late', h.is_late, 'pages', (select count(*) from fv.file f where f.handin_id = h.id and f.kind = 'page'
                                                              and f.gone_at is null))
      from fv.handin h where h.id = p_handin
$$;

-- What a finish can no longer take the place of, or join: { error }, with the send dropped when it can never be finished.
create function fv.finish_refused(p_visit fv.visit, p_sending fv.sending, p_in fv.handin, p_pages integer) returns jsonb
language plpgsql set search_path = '' as $$
declare
    _r   jsonb;
    _why text;
begin
    if p_sending.kind = 'revision' then
        _r := fv.revision_of(p_visit.student, p_sending.assessment_id);
        _why := case when coalesce(_r->>'state', 'returned') = 'returned' then 'no_revision'
                     when _r->>'state' = 'grading' then 'grading_started'
                     when fv.next_version(p_visit.student, p_sending.assessment_id, _r) <> p_sending.version then 'request_changed'
                     when not (_r->>'inBy')::boolean then 'cannot_change' end;
    elsif p_sending.kind = 'replace' and p_in.id is distinct from p_sending.replaces_id then
        _why := 'not_found';
    elsif p_in.id is not null then
        _why := case when p_sending.kind = 'new' and (p_in.by_student or p_in.on_paper
                                                      or fv.is_revising(p_visit.student, p_sending.assessment_id)) then 'already_sent'
                     when fv.is_begun(p_visit.student, p_sending.assessment_id) then 'grading_started' end;
    end if;
    if _why is not null then
        delete from fv.sending where id = p_sending.id;
        return fv.no(_why);
    end if;
    if p_sending.kind <> 'revision' and fv.teachers_pages(p_in.id) + p_pages > 30 then
        return fv.no('too_many_pages', jsonb_build_object('room', greatest(30 - fv.teachers_pages(p_in.id), 0)));
    end if;
    return null;
end;
$$;

create function fv.send_finish(p_session text, p_student uuid, p_sending uuid, p_files jsonb, p_is_revision boolean) returns jsonb
language plpgsql set search_path = '' as $$
declare
    _v     fv.visit;
    _s     fv.sending;
    _a     fv.assessment;
    _in    fv.handin;
    _w     fv.window;
    _files record;
    _no    jsonb;
begin
    _v := fv.visit_of(p_session, p_student, true);
    if _v.error is not null then return fv.no(_v.error); end if;
    perform fv.class_lock(_v.class);
    select * into _s from fv.sending where id = p_sending and student_id = p_student;
    perform fv.sends_expired(_v.class);
    if _s.started_at < now() - interval '2 hours' then return fv.no('expired'); end if;
    if _s.id is null then
        -- The same finish again; or it was never there, or was dropped for a newer one.
        select * into _in from fv.handin where id = p_sending and student_id = p_student and by_student and gone_at is null;
        return case when _in.id is not null and (_in.version > 1) = p_is_revision then fv.sent_answered(_in.id, true)
                    else fv.no('not_found') end;
    end if;
    if (_s.kind = 'revision') <> p_is_revision then return fv.no('not_found'); end if;
    perform fv.files_checked(_s.id, p_files);
    if not (select send_work from fv.class where id = _v.class) then return fv.no('send_off'); end if;
    select * into _a from fv.assessment a where a.id = _s.assessment_id and a.gone_at is null
       and (p_is_revision or p_student <> all (a.left_out) or fv.is_listed(a, p_student, _v.today));
    if _a.id is null then return fv.no('not_found'); end if;
    if _a.takes = '{}' then return fv.no('not_taking_work'); end if;
    -- Started while it was open, it may be finished after, and is late.
    _w := fv.work_window(_a, _v.today);
    if not p_is_revision and not _w.is_open
       and (_s.started_at at time zone fv.zone((select time_zone from fv.class where id = _v.class)))::date > _w.closes then
        return fv.no('work_closed', jsonb_build_object('closed_on', _w.closes));
    end if;
    select * into _files from fv.files_stored(_s.id, p_files);
    if _files.missing <> '[]' then return fv.no('missing_pages', jsonb_build_object('missing', _files.missing)); end if;
    if _files.bad <> '[]' then return fv.no('bad_file', jsonb_build_object('files', _files.bad)); end if;
    if p_is_revision then
        select h.* into _in from fv.handin h where h.id = (fv.revision_of(p_student, _a.id)->>'in')::uuid;
    else
        select * into _in from fv.handed_in(p_student, _a.id);
    end if;
    _no := fv.finish_refused(_v, _s, _in, jsonb_array_length(p_files));
    if _no is not null then return _no; end if;
    _s.is_late := case when p_is_revision then _s.is_late else _w.is_late or not _w.is_open end;
    perform fv.hand_in(_v, _s, _in, p_files);
    return fv.sent_answered(_s.id, false);
end;
$$;

-- Puts it in, in place of what was in. Pages the teacher had added to that move to it, after its own, and so do a recording and
-- a link, which the student or their group handed in beside it.
create function fv.hand_in(p_visit fv.visit, p fv.sending, p_in fv.handin, p_files jsonb) returns void
language plpgsql set search_path = '' as $$
declare
    _c fv.change := fv.student_change(p_visit);
begin
    set constraints fv.already_in deferred;
    insert into fv.handin (id, class_id, student_id, assessment_id, version, by_student, is_late, note, followed_plan, writing,
                           link, recording, transcript, request_id, created_at, number)
    values (p.id, p.class_id, p.student_id, p.assessment_id, coalesce(p_in.version, p.version), true, p.is_late, p.note,
            p.followed_plan, p.writing, p_in.link, p_in.recording, p_in.transcript, p.request_id, _c.made_at, _c.number);
    insert into fv.file (id, class_id, handin_id, kind, position, type, bytes, small_bytes, sha256, width, height, by_student,
                         arrived_at, number)
    select f.id, f.class_id, p.id, f.kind, coalesce(x.n, 0), f.type, o.size, t.size, coalesce(x.e->>'sha256', f.sha256), f.width, f.height,
           true, _c.made_at, _c.number
      from fv.sending_file f
      left join jsonb_array_elements(p_files) with ordinality x (e, n) on (x.e->>'file_id')::uuid = f.id
      left join lateral fv.stored_file(f.class_id || '/' || f.id) o on true
      left join lateral fv.stored_file(f.class_id || '/' || f.id || '-small') t on true
     where f.sending_id = p.id and (x.e is not null or f.kind = 'original');
    if p_in.id is not null then
        perform fv.things_land(_c, coalesce((
            select jsonb_agg(e) from fv.file f, lateral (values
                       (fv.put_edit('file', f.id, 'handin', to_jsonb(p.id))),
                       (fv.put_edit('file', f.id, 'position', to_jsonb(f.position + case when f.kind = 'audio' then 0 else 1 + jsonb_array_length(p_files) end)))) v (e)
             where f.handin_id = p_in.id and f.gone_at is null and (not f.by_student or f.kind = 'audio')), '[]'));
        perform set_config('fv.is_replacing', 'on', true);
        perform fv.things_land(_c, jsonb_build_array(fv.put_edit('handin', p_in.id, 'here', 'false')));
        perform set_config('fv.is_replacing', '', true);
    end if;
    set constraints fv.already_in immediate;
    perform fv.files_fit(_c);
    -- The draft it was sent from is done, unless they have gone on with it.
    delete from fv.draft where student_id = p.student_id and assessment_id = p.assessment_id and rev = p.writing_rev;
    delete from fv.sending where id = p.id;
end;
$$;

create function student_submit.send_finish(p_session text, p_student uuid, p_sending uuid, p_files jsonb, p_address text) returns jsonb
language sql security definer set search_path = '' as $$
    select fv.send_finish(p_session, p_student, p_sending, p_files, false) - 'version'
$$;

create function student_submit.revision_finish(p_session text, p_student uuid, p_sending uuid, p_files jsonb, p_address text) returns jsonb
language sql security definer set search_path = '' as $$
    select fv.send_finish(p_session, p_student, p_sending, p_files, true)
$$;

-- Writing sent, with pages or without. Without, there is nothing to go up, so it is handed in at once.
create function student_submit.writing_start(p_session text, p_student uuid, p_work uuid, p_kind text, p_pages jsonb, p_rev integer,
                                             p_note text, p_plan text, p_request uuid, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _r jsonb;
begin
    if coalesce(p_kind, '') not in ('new', 'replace', 'revision') or coalesce(p_rev, 0) < 1 then
        raise exception 'not a send of writing' using errcode = '22023';
    end if;
    _r := fv.send_start(p_session, p_student, p_work, row (p_kind, p_pages, p_note, case when p_kind <> 'revision' then p_plan end,
                                                           p_request, p_rev, null, null)::fv.start);
    if _r->>'ok' = 'true' and p_pages = '[]' then
        _r := fv.send_finish(p_session, p_student, (_r->>'submission_id')::uuid, '[]', p_kind = 'revision');
        if _r->>'ok' = 'true' then _r := _r || '{"state": "sent", "files": []}'; end if;
    end if;
    return case when p_kind = 'revision' then _r else _r - 'version' end;
end;
$$;

-- Unsend, until their teacher has begun to mark it. A send on its way goes always. Pages the teacher had added are not theirs to
-- take: those stay, as the teacher's.
create function student_submit.unsend(p_session text, p_student uuid, p_work uuid, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _v           fv.visit := fv.visit_of(p_session, p_student, true);
    _a           fv.assessment;
    _in          fv.handin;
    _w           fv.window;
    _is_dropped  boolean;
    _kept        integer;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    perform fv.class_lock(_v.class);
    perform fv.sends_expired(_v.class);
    select * into _a from fv.assessment where id = p_work and class_id = _v.class;
    if _a.id is null then return fv.no('not_found'); end if;
    delete from fv.sending where student_id = p_student and assessment_id = _a.id;
    _is_dropped := found;
    select * into _in from fv.handed_in(p_student, _a.id);
    if _in.id is null then return jsonb_build_object('ok', true, 'unsent', false, 'cancelled', _is_dropped, 'pages', 0, 'kept', 0); end if;
    _w := fv.work_window(_a, _v.today);
    if not _in.by_student then return fv.no('cannot_change'); end if;
    if not (select send_work from fv.class where id = _v.class) then return fv.no('send_off'); end if;
    if _a.takes = '{}' then return fv.no('not_taking_work'); end if;
    if not _w.is_open then return fv.no('work_closed', jsonb_build_object('closed_on', _w.closes)); end if;
    if fv.is_begun(p_student, _a.id) then return fv.no('grading_started'); end if;
    _kept := fv.teachers_pages(_in.id);
    return jsonb_build_object('ok', true, 'unsent', true, 'cancelled', _is_dropped, 'pages', fv.take_out(_v, _in, _kept > 0), 'kept', _kept);
end;
$$;

-- Takes out what a student sent, and answers how many pages of theirs it had. p_keeps: the teacher's pages stay behind, and
-- so does a recording, which is its own to take back (student-sound.sql).
create function fv.take_out(p_visit fv.visit, p_in fv.handin, p_keeps boolean) returns integer
language plpgsql set search_path = '' as $$
declare
    _c     fv.change := fv.student_change(p_visit);
    _pages integer;
begin
    select count(*) into _pages from fv.file where handin_id = p_in.id and kind = 'page' and gone_at is null and by_student;
    if not p_keeps then
        perform fv.things_land(_c, jsonb_build_array(fv.put_edit('handin', p_in.id, 'here', 'false')));
        return _pages;
    end if;
    perform fv.things_land(_c, coalesce((select jsonb_agg(fv.put_edit('file', f.id, 'here', 'false')) from fv.file f
                                          where f.handin_id = p_in.id and f.gone_at is null and f.by_student
                                            and f.kind <> 'audio'), '[]'));
    if p_in.writing is not null then
        insert into fv.draft (student_id, assessment_id, class_id, body, chars)
        values (p_in.student_id, p_in.assessment_id, p_in.class_id, p_in.writing, char_length(fv.writing_words(p_in.writing)))
            on conflict do nothing;
    end if;
    update fv.handin set by_student = false, note = null, followed_plan = null, writing = null, request_id = null, number = _c.number
     where id = p_in.id;
    return _pages;
end;
$$;

create function student_submit.revision_unsend(p_session text, p_student uuid, p_work uuid, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _v          fv.visit := fv.visit_of(p_session, p_student, true);
    _in         fv.handin;
    _r          jsonb;
    _is_dropped boolean;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    perform fv.class_lock(_v.class);
    perform fv.sends_expired(_v.class);
    if not exists (select 1 from fv.assessment where id = p_work and class_id = _v.class and gone_at is null) then return fv.no('not_found'); end if;
    delete from fv.sending where student_id = p_student and assessment_id = p_work and kind = 'revision';
    _is_dropped := found;
    _r := fv.revision_of(p_student, p_work);
    select * into _in from fv.handin where id = (_r->>'in')::uuid;
    if _in.id is null then return jsonb_build_object('ok', true, 'unsent', false, 'cancelled', _is_dropped, 'pages', 0); end if;
    if _r->>'state' <> 'sent' then return fv.no('grading_started'); end if;
    if not _in.by_student or exists (select 1 from fv.file where handin_id = _in.id and gone_at is null and not by_student) then
        return fv.no('cannot_change');
    end if;
    return jsonb_build_object('ok', true, 'unsent', true, 'cancelled', _is_dropped, 'pages', fv.take_out(_v, _in, false));
end;
$$;

grant execute on function student_submit.send_finish(text, uuid, uuid, jsonb, text),
    student_submit.revision_finish(text, uuid, uuid, jsonb, text), student_submit.unsend(text, uuid, uuid, text),
    student_submit.revision_unsend(text, uuid, uuid, text),
    student_submit.writing_start(text, uuid, uuid, text, jsonb, integer, text, text, uuid, text) to fv_student_submit;
