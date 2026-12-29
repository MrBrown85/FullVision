-- Making a recording: a part started and put up, named, trimmed, moved, split or deleted, until it is sent.
create function student_submit.rec_part_start(p_session text, p_student uuid, p_work uuid, p_name text, p_ms integer, p_peaks jsonb,
                                              p_type text, p_bytes bigint, p_request uuid, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _ask fv.sound_call := fv.sound_ask(p_session, p_student, p_work, true);
    _p   fv.recording_part;
    _no  jsonb;
begin
    if _ask.error is not null then return fv.no(_ask.error); end if;
    select * into _p from fv.recording_part where student_id = p_student and request_id = p_request and gone_at is null;
    if _p.id is not null then return fv.part_started(_p, true); end if;
    _no := fv.sound_refused(_ask, 'recording');
    if _no is not null then return _no; end if;
    if fv.is_sound_held(_ask) then return fv.no('already_sent'); end if;
    perform fv.sends_expired((_ask.visit).class);
    if (select count(*) from fv.sound_parts(_ask)) >= 60 then return fv.no('too_many_parts'); end if;
    _no := coalesce(fv.part_room(p_student, p_bytes), fv.card_may((_ask.visit).card, 'recording', 600));
    if _no is not null then return _no; end if;
    if fv.is_class_full((_ask.visit).class, 1, p_bytes) then return fv.no('class_full'); end if;
    insert into fv.recording_part (id, class_id, student_id, assessment_id, request_id, position, name, ms, keep, peaks, speakers, type, bytes)
    values (gen_random_uuid(), (_ask.visit).class, p_student, p_work, p_request,
            (select coalesce(max(p.position), 0) + 1 from fv.sound_parts(_ask) p), nullif(btrim(p_name), ''), p_ms,
            jsonb_build_array(jsonb_build_array(0, p_ms)), coalesce(p_peaks, '[]'), array[p_student], p_type, p_bytes)
    returning * into _p;
    return fv.part_started(_p, false);
end;
$$;

create function fv.part_place(p fv.recording_part) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object('bucket', 'student-audio',
                              'path', concat_ws('/', p.class_id, p.assessment_id, p.student_id, coalesce(p.plays, p.id)))
$$;

create function fv.part_started(p fv.recording_part, p_again boolean) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object('ok', true, 'replayed', p_again, 'part_id', p.id, 'finish_by', p.created_at + interval '2 hours',
                              'part', fv.sound_part_seen(p)) || fv.part_place(p)
$$;

-- So one student can't fill the class: three parts going up at once, and 1 GB started in an hour.
create function fv.part_room(p_student uuid, p_bytes bigint) returns jsonb
language sql stable set search_path = '' as $$
    select case when count(*) filter (where p.arrived_at is null and p.gone_at is null) >= 3 then fv.no('too_many_uploading')
                when coalesce(sum(p.bytes) filter (where p.created_at > now() - interval '1 hour'), 0) + p_bytes > 1073741824
                then fv.no('too_many', jsonb_build_object('retry_after_s', greatest(1, ceil(extract(epoch from
                         min(p.created_at) filter (where p.created_at > now() - interval '1 hour') + interval '1 hour' - now())))::integer)) end
      from fv.recording_part p where p.student_id = p_student and p.plays is null
$$;

-- What the page's server reads, before a finish.
create function student_submit.rec_part_where(p_session text, p_student uuid, p_part uuid, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _v fv.visit := fv.visit_of(p_session, p_student, true);
    _p fv.recording_part;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    select * into _p from fv.recording_part where id = p_part and student_id = p_student and gone_at is null;
    if _p.id is null then return fv.no('not_found'); end if;
    if _p.arrived_at is not null then return '{"ok": true, "ready": true}'; end if;
    return jsonb_build_object('ok', true, 'ready', false, 'mime', _p.type, 'declared_bytes', _p.bytes) || fv.part_place(_p);
end;
$$;

-- p_is_sound: whether what the server read is sound of the kind it was to be. One that isn't taken goes.
create function student_submit.rec_part_finish(p_session text, p_student uuid, p_part uuid, p_is_sound boolean, p_sha256 text, p_address text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _v      fv.visit := fv.visit_of(p_session, p_student, true);
    _p      fv.recording_part;
    _w      fv.window;
    _stored record;
    _why    text;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    perform fv.class_lock(_v.class);
    select * into _p from fv.recording_part where id = p_part and student_id = p_student and gone_at is null;
    if _p.id is null then return fv.no('gone'); end if;
    if _p.arrived_at is not null then return jsonb_build_object('ok', true, 'replayed', true, 'part', fv.sound_part_seen(_p)); end if;
    select size, split_part(type, ';', 1) as type into _stored from fv.stored_file(_p.class_id || '/' || _p.id);
    select w.* into _w from fv.assessment a, fv.work_window(a, _v.today) w where a.id = _p.assessment_id;
    _why := case when _p.created_at < now() - interval '2 hours' then 'gone'
                 when not p_is_sound then 'not_audio'
                 when _stored.size is null then 'missing'
                 when _stored.size > _p.bytes or _stored.type is distinct from _p.type then 'bad_file'
                 -- Started while it was open, it may be finished after.
                 when not _w.is_open
                      and ((_p.created_at at time zone fv.zone((select time_zone from fv.class where id = _v.class)))::date <= _w.closes) is not true
                 then 'work_closed' end;
    if _why is not null then
        if _why <> 'missing' then delete from fv.recording_part where id = _p.id; end if;
        return fv.no(_why);
    end if;
    update fv.recording_part set bytes = _stored.size, sha256 = p_sha256, arrived_at = now(), updated_at = now() where id = _p.id returning * into _p;
    return jsonb_build_object('ok', true, 'replayed', false, 'part', fv.sound_part_seen(_p));
end;
$$;

-- What each change to a part asks first: that the group has it, and that the recording isn't in.
create function fv.part_ask(p_session text, p_student uuid, p_part uuid, out ask fv.sound_call, out part fv.recording_part, out no jsonb)
language plpgsql set search_path = '' as $$
declare
    _work uuid := (select assessment_id from fv.recording_part where id = p_part and gone_at is null);
begin
    if _work is null then
        no := fv.no(coalesce((fv.visit_of(p_session, p_student, true)).error, 'not_found'));
        return;
    end if;
    ask := fv.sound_ask(p_session, p_student, _work, true);
    if ask.error is null then select p.* into part from fv.sound_parts(ask) p where p.id = p_part; end if;
    no := case when ask.error is not null then fv.no(ask.error)
               when part.id is null then fv.no('not_found')
               when ask.refusal is not null then fv.no(ask.refusal)
               when not ask.is_open then fv.no('work_closed', jsonb_build_object('closed_on', ask.closes))
               when fv.is_sound_held(ask) then fv.no('already_sent') end;
end;
$$;

-- Anyone in the group may name a part or say who speaks in it. What of it is kept is for the one who recorded it.
create function student_submit.rec_part_update(p_session text, p_student uuid, p_part uuid, p_patch jsonb, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _on       record;
    _p        fv.recording_part;
    _speakers uuid[];
    _no       jsonb;
begin
    select * into _on from fv.part_ask(p_session, p_student, p_part);
    if _on.no is not null then return _on.no; end if;
    _p := _on.part;
    if p_patch ? 'keep' and _p.student_id <> p_student then return fv.no('not_yours'); end if;
    if p_patch ? 'keep' and not fv.are_ranges(p_patch->'keep', _p.ms) then raise exception 'not what is kept of it' using errcode = '22023'; end if;
    _speakers := array(select distinct x::uuid from jsonb_array_elements_text(p_patch->'speakers') x order by 1);
    if not _speakers <@ (_on.ask).members then return fv.no('not_in_group'); end if;
    _no := fv.card_may(((_on.ask).visit).card, 'recording', 600);
    if _no is not null then return _no; end if;
    update fv.recording_part
       set name = case when p_patch ? 'name' then nullif(btrim(p_patch->>'name'), '') else name end, keep = coalesce(p_patch->'keep', keep),
           speakers = case when p_patch ? 'speakers' then _speakers else speakers end, updated_at = now()
     where id = _p.id returning * into _p;
    return jsonb_build_object('ok', true, 'part', fv.sound_part_seen(_p));
end;
$$;

-- Numbers the group's parts again: 1, 2, 3.
create function fv.parts_order(p_ids uuid[]) returns void
language sql set search_path = '' as $$
    update fv.recording_part p set position = x.n from unnest(p_ids) with ordinality x (id, n) where p.id = x.id and p.position <> x.n
$$;

create function student_submit.rec_part_move(p_session text, p_student uuid, p_part uuid, p_before uuid, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _on    record;
    _order uuid[];
    _at    integer;
    _no    jsonb;
begin
    select * into _on from fv.part_ask(p_session, p_student, p_part);
    if (_on.part).id is not null then
        _order := array(select p.id from fv.sound_parts(_on.ask) p where p.id <> p_part);
        if p_before is not null and p_before <> all (_order) then return fv.no('not_found'); end if;
    end if;
    if _on.no is not null then return _on.no; end if;
    _no := fv.card_may(((_on.ask).visit).card, 'recording', 600);
    if _no is not null then return _no; end if;
    _at := coalesce(array_position(_order, p_before), cardinality(_order) + 1);
    _order := _order[:_at - 1] || p_part || _order[_at:];
    perform fv.parts_order(_order);
    update fv.recording_part set updated_at = now() where id = p_part;
    return jsonb_build_object('ok', true, 'order', _order);
end;
$$;

create function fv.part_split(p_part fv.recording_part, p_second fv.recording_part, p_ask fv.sound_call, p_again boolean) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object('ok', true, 'replayed', p_again, 'part', fv.sound_part_seen(p_part), 'second', fv.sound_part_seen(p_second),
                              'order', array(select p.id from fv.sound_parts(p_ask) p))
$$;

-- Split Here, at a moment of its file: the part keeps what was kept before it, and a new one right after it keeps the rest and
-- plays the same file. At least a second of what is heard must be on each side.
create function student_submit.rec_part_split(p_session text, p_student uuid, p_part uuid, p_at integer, p_request uuid, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _on    record;
    _p     fv.recording_part;
    _n     fv.recording_part;
    _first jsonb;
    _rest  jsonb;
    _no    jsonb;
begin
    select * into _on from fv.part_ask(p_session, p_student, p_part);
    _p := _on.part;
    if _p.id is not null then
        select * into _n from fv.recording_part where student_id = p_student and request_id = p_request and gone_at is null;
        if _n.id is not null and _n.plays is distinct from coalesce(_p.plays, _p.id) then
            raise exception 'that request was for something else' using errcode = '22023';
        end if;
        if _n.id is not null then return fv.part_split(_p, _n, _on.ask, true); end if;
    end if;
    if _on.no is not null then return _on.no; end if;
    if _p.student_id <> p_student then return fv.no('not_yours'); end if;
    if _p.arrived_at is null then return fv.no('uploading'); end if;
    select jsonb_agg(jsonb_build_array(r->0, least((r->>1)::integer, p_at)) order by n) filter (where (r->>0)::integer < p_at),
           jsonb_agg(jsonb_build_array(greatest((r->>0)::integer, p_at), r->1) order by n) filter (where (r->>1)::integer > p_at)
      into _first, _rest from jsonb_array_elements(_p.keep) with ordinality x (r, n);
    if coalesce(fv.kept_ms(_first), 0) < 1000 or coalesce(fv.kept_ms(_rest), 0) < 1000
       or not exists (select 1 from jsonb_array_elements(_p.keep) r where p_at between (r->>0)::integer and (r->>1)::integer) then
        return fv.no('bad_split');
    end if;
    _no := fv.card_may(((_on.ask).visit).card, 'recording', 600);
    if _no is not null then return _no; end if;
    if (select count(*) from fv.sound_parts(_on.ask)) >= 60 then return fv.no('too_many_parts'); end if;
    _n := _p;
    _n.id := gen_random_uuid();
    _n.request_id := p_request;
    _n.name := null;
    _n.keep := _rest;
    _n.plays := coalesce(_p.plays, _p.id);
    _n.updated_at := now();
    insert into fv.recording_part select _n.*;
    update fv.recording_part set keep = _first, updated_at = now() where id = _p.id;
    perform fv.parts_order(array(select p.id from fv.sound_parts(_on.ask) p where p.position < _p.position) || _p.id || _n.id
                           || array(select p.id from fv.sound_parts(_on.ask) p where p.position > _p.position));
    select * into _p from fv.recording_part where id = _p.id;
    select * into _n from fv.recording_part where id = _n.id;
    return fv.part_split(_p, _n, _on.ask, false);
end;
$$;

-- One's own part. It can be done after the piece closes.
create function student_submit.rec_part_delete(p_session text, p_student uuid, p_part uuid, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _p   fv.recording_part;
    _ask fv.sound_call;
    _no  jsonb;
begin
    select * into _p from fv.recording_part where id = p_part and gone_at is null;
    if _p.id is null then
        _ask.visit := fv.visit_of(p_session, p_student, true);
        return case when (_ask.visit).error is not null then fv.no((_ask.visit).error) else '{"ok": true, "deleted": false}' end;
    end if;
    _ask := fv.sound_ask(p_session, p_student, _p.assessment_id, true);
    if _ask.error is not null then return fv.no(_ask.error); end if;
    if _p.student_id <> p_student then return fv.no(case when _p.student_id = any (_ask.members) then 'not_yours' else 'not_found' end); end if;
    if fv.is_sound_held(_ask) then return fv.no('already_sent'); end if;
    _no := fv.card_may((_ask.visit).card, 'recording', 600);
    if _no is not null then return _no; end if;
    -- One that never went up whole is nothing to keep.
    delete from fv.recording_part where id = _p.id and arrived_at is null;
    update fv.recording_part set gone_at = now(), updated_at = now() where id = _p.id;
    return '{"ok": true, "deleted": true}';
end;
$$;

grant execute on function student_submit.rec_part_start(text, uuid, uuid, text, integer, jsonb, text, bigint, uuid, text),
    student_submit.rec_part_where(text, uuid, uuid, text), student_submit.rec_part_finish(text, uuid, uuid, boolean, text, text),
    student_submit.rec_part_update(text, uuid, uuid, jsonb, text), student_submit.rec_part_move(text, uuid, uuid, uuid, text),
    student_submit.rec_part_split(text, uuid, uuid, integer, uuid, text), student_submit.rec_part_delete(text, uuid, uuid, text)
    to fv_student_submit;
