-- Sending a recording or a link, and taking it back. Anyone in the group does it for all of them.

-- What it goes on: a hand-in that is there, or a new one of this version. is_late: null, by the piece's own due date.
create type fv.sound_spot as (no jsonb, handin uuid, version smallint, is_late boolean);

-- For a student asked to do their work again. No spot and no refusal: nobody asked.
create function fv.sound_again(p_ask fv.sound_call) returns fv.sound_spot
language plpgsql set search_path = '' as $$
declare
    _spot  fv.sound_spot;
    _who   uuid  := (p_ask.visit).student;
    _r     jsonb := fv.revision_of(_who, (p_ask.work).id);
    _state text  := fv.asked_again(_who, (p_ask.work).id);
    _in    fv.handin;
begin
    if _state in ('grading', 'returned') then _spot.no := fv.no('grading_started'); end if;
    if _state = 'sent' then
        select * into _in from fv.handin where id = (_r->>'in')::uuid;
        if _in.by_student and _in.recording is null then _spot.handin := _in.id; else _spot.no := fv.no('already_sent'); end if;
    elsif _state = 'open' then
        _spot.version := fv.next_version(_who, (p_ask.work).id, _r);
        _spot.is_late := coalesce((p_ask.visit).today > (_r->>'reviseBy')::date, false);
    end if;
    return _spot;
end;
$$;

-- What the group has in with a recording or a link; else what this student has in; else work of its own, made now.
create function fv.sound_place(p_ask fv.sound_call) returns fv.sound_spot
language plpgsql set search_path = '' as $$
declare
    _spot fv.sound_spot;
    _who  uuid := (p_ask.visit).student;
    _in   fv.handin;
begin
    select id into _spot.handin from fv.sound_in(p_ask);
    if _spot.handin is not null then return _spot; end if;
    if fv.asked_again(_who, (p_ask.work).id) is not null then
        _spot.no := fv.no('revision_open');
        return _spot;
    end if;
    select * into _in from fv.handed_in(_who, (p_ask.work).id);
    if _in.id is null then
        _spot.version := 1;
        _spot.no := fv.card_may((p_ask.visit).card, 'send', 20);
    else
        _spot.handin := _in.id;
        _spot.no := case when _in.on_paper then fv.no('already_sent') when fv.is_begun(_who, _in.assessment_id) then fv.no('grading_started') end;
    end if;
    return _spot;
end;
$$;

-- Where it goes, made if it isn't there.
create function fv.sound_handin(p_ask fv.sound_call, p_spot fv.sound_spot, p_change fv.change) returns uuid
language plpgsql set search_path = '' as $$
declare
    _id uuid := coalesce(p_spot.handin, gen_random_uuid());
begin
    if p_spot.handin is null then
        insert into fv.handin (id, class_id, student_id, assessment_id, version, by_student, is_late, created_at, number)
        values (_id, p_change.class_id, (p_ask.visit).student, (p_ask.work).id, p_spot.version, true,
                coalesce(p_spot.is_late, p_ask.is_late), p_change.made_at, p_change.number);
    else
        update fv.handin set number = p_change.number where id = _id;
    end if;
    return _id;
end;
$$;

create function fv.sound_sent(p fv.handin, p_again boolean) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object('ok', true, 'replayed', p_again, 'submission_id', p.id, 'sent_at', p.recording->'at',
                              'late', p.recording->'isLate', 'ms', p.recording->'ms',
                              'parts', (select count(*) from fv.file f where f.handin_id = p.id and f.kind = 'audio' and f.gone_at is null))
$$;

-- Hands in the group's parts as they are now, once every one of them is stored.
create function student_submit.rec_send(p_session text, p_student uuid, p_work uuid, p_transcript jsonb, p_request uuid, p_address text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _ask   fv.sound_call := fv.sound_ask(p_session, p_student, p_work, true);
    _said  jsonb         := nullif(p_transcript, 'null') - 'by';
    _in    fv.handin;
    _spot  fv.sound_spot;
    _parts fv.recording_part[];
    _c     fv.change;
    _no    jsonb;
begin
    if _ask.error is not null then return fv.no(_ask.error); end if;
    if not fv.is_transcript(_said) and _said is not null then raise exception 'not a transcript' using errcode = '22023'; end if;
    select * into _in from fv.handin h where h.assessment_id = p_work and h.gone_at is null
       and h.recording->>'request' = p_request::text and h.recording->>'by' = p_student::text;
    if _in.id is not null then return fv.sound_sent(_in, true); end if;
    _no := fv.sound_refused(_ask, 'recording');
    if _no is not null then return _no; end if;
    perform fv.sends_expired((_ask.visit).class);
    if fv.asked_again(p_student, p_work) is null and (select recording from fv.sound_in(_ask)) is not null then return fv.no('already_sent'); end if;
    _parts := array(select p from fv.sound_parts(_ask) p);
    if exists (select 1 from unnest(_parts) p where p.arrived_at is null) then return fv.no('uploading'); end if;
    if _parts = '{}' then return fv.no('no_parts'); end if;
    _spot := fv.sound_again(_ask);
    if num_nonnulls(_spot.no, _spot.handin, _spot.version) = 0 then _spot := fv.sound_place(_ask); end if;
    if _spot.no is not null then return _spot.no; end if;
    _c := fv.student_change(_ask.visit);
    _in.id := fv.sound_handin(_ask, _spot, _c);
    insert into fv.file (id, class_id, handin_id, kind, position, type, bytes, sha256, audio, stored_as, by_student, arrived_at, number)
    select gen_random_uuid(), p.class_id, _in.id, 'audio', p.ordinality, p.type, p.bytes, p.sha256,
           jsonb_build_object('part', p.id, 'name', p.name, 'by', p.student_id, 'speakers', p.speakers, 'ms', p.ms, 'keep', p.keep, 'peaks', p.peaks),
           coalesce(p.plays, p.id), true, p.arrived_at, _c.number
      from unnest(_parts) with ordinality p;
    update fv.handin
       set recording = jsonb_build_object('ms', (select sum(fv.kept_ms(p.keep)) from unnest(_parts) p), 'by', p_student, 'at', _c.made_at,
                                          'isLate', coalesce(_spot.is_late, _ask.is_late), 'request', p_request, 'transcript', _said)
     where id = _in.id returning * into _in;
    return fv.sound_sent(_in, false);
end;
$$;

-- A link, in place of the one that is in.
create function student_submit.rec_link(p_session text, p_student uuid, p_work uuid, p_url text, p_request uuid, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _ask      fv.sound_call := fv.sound_ask(p_session, p_student, p_work, true);
    _in       fv.handin;
    _spot     fv.sound_spot;
    _c        fv.change;
    _no       jsonb;
    _is_again boolean;
begin
    if _ask.error is not null then return fv.no(_ask.error); end if;
    select * into _in from fv.handin h where h.assessment_id = p_work and h.gone_at is null
       and h.link->>'request' = p_request::text and h.link->>'by' = p_student::text;
    _is_again := _in.id is not null;
    if not _is_again then
        _no := fv.sound_refused(_ask, 'link');
        if _no is not null then return _no; end if;
        _spot := fv.sound_place(_ask);
        if _spot.no is not null then return _spot.no; end if;
        if _spot.handin is not null and fv.is_sound_begun(_ask) then return fv.no('grading_started'); end if;
        _c := fv.student_change(_ask.visit);
        _in.id := fv.sound_handin(_ask, _spot, _c);
        update fv.handin set link = jsonb_build_object('url', btrim(p_url), 'by', p_student, 'at', _c.made_at, 'request', p_request)
         where id = _in.id returning * into _in;
    end if;
    return jsonb_build_object('ok', true, 'replayed', _is_again, 'submission_id', _in.id, 'url', _in.link->'url', 'at', _in.link->'at');
end;
$$;

-- Takes back the recording and the link. The parts stay the group's to go on with. A hand-in with nothing else in it goes;
-- one with pages or writing, or that the teacher made, stays without them.
create function student_submit.rec_unsend(p_session text, p_student uuid, p_work uuid, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _ask fv.sound_call := fv.sound_ask(p_session, p_student, p_work, true);
    _in  fv.handin;
    _c   fv.change;
begin
    if _ask.error is not null then return fv.no(_ask.error); end if;
    select * into _in from fv.sound_in(_ask);
    if _in.id is null then return '{"ok": true, "unsent": false}'; end if;
    if _ask.refusal is not null then return fv.no(_ask.refusal); end if;
    if not _ask.is_open then return fv.no('work_closed', jsonb_build_object('closed_on', _ask.closes)); end if;
    if not fv.can_sound_unsend(_ask, _in) then return fv.no('grading_started'); end if;
    _c := fv.student_change(_ask.visit);
    if _in.by_student and _in.writing is null
       and not exists (select 1 from fv.file where handin_id = _in.id and kind <> 'audio' and gone_at is null) then
        perform fv.things_land(_c, jsonb_build_array(fv.put_edit('handin', _in.id, 'here', 'false')));
    else
        perform fv.things_land(_c, coalesce((select jsonb_agg(fv.put_edit('file', f.id, 'here', 'false')) from fv.file f
                                              where f.handin_id = _in.id and f.kind = 'audio' and f.gone_at is null), '[]'));
        update fv.handin set recording = null, link = null, number = _c.number where id = _in.id;
    end if;
    return '{"ok": true, "unsent": true}';
end;
$$;

grant execute on function student_submit.rec_send(text, uuid, uuid, jsonb, uuid, text), student_submit.rec_link(text, uuid, uuid, text, uuid, text),
    student_submit.rec_unsend(text, uuid, uuid, text) to fv_student_submit;
