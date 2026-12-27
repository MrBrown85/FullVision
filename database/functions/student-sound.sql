-- A recording on the student's page: its parts as they are now, how it stands, and what came back with it. Making one is in
-- student-soundpart.sql, sending it in student-soundsend.sql, and one cut off in student-take.sql.
create function fv.sound_ask(p_session text, p_student uuid, p_work uuid, p_writes boolean) returns fv.sound_call
language plpgsql set search_path = '' as $$
declare
    _ask fv.sound_call;
    _w   fv.window;
begin
    _ask.visit := fv.visit_of(p_session, p_student, p_writes);
    _ask.error := (_ask.visit).error;
    if _ask.error is not null then return _ask; end if;
    if p_writes then perform fv.class_lock((_ask.visit).class); end if;
    select a into _ask.work from fv.listed(_ask.visit, p_work) a;
    if (_ask.work).id is null then
        _ask.error := 'not_found';
        return _ask;
    end if;
    _w := fv.work_window(_ask.work, (_ask.visit).today);
    _ask.closes := _w.closes;
    _ask.is_open := _w.is_open;
    _ask.is_late := _w.is_late;
    _ask.members := fv.mates(p_student, _ask.work);
    _ask.refusal := case when not (select send_work from fv.class where id = (_ask.visit).class) then 'send_off'
                         when (_ask.work).takes = '{}' then 'not_taking_work'
                         when not (_ask.work).takes && array['recording', 'link'] then 'kind_off' end;
    return _ask;
end;
$$;

-- Why this kind can't be sent now, or null.
create function fv.sound_refused(p_ask fv.sound_call, p_kind text) returns jsonb
language sql stable set search_path = '' as $$
    select case when p_ask.refusal is not null then fv.no(p_ask.refusal)
                when p_kind <> all ((p_ask.work).takes) then fv.no('kind_off')
                when not p_ask.is_open then fv.no('work_closed', jsonb_build_object('closed_on', p_ask.closes)) end
$$;

create function fv.sound_parts(p_ask fv.sound_call) returns setof fv.recording_part
language sql stable set search_path = '' as $$
    select p.* from fv.recording_part p
     where p.assessment_id = (p_ask.work).id and p.student_id = any (p_ask.members) and p.gone_at is null
     order by p.position, p.created_at, p.id
$$;

create function fv.sound_part_seen(p fv.recording_part) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object('id', p.id, 'name', p.name, 'by', p.student_id, 'speakers', p.speakers, 'ms', p.ms, 'keep', p.keep,
                              'peaks', p.peaks, 'mime', p.type, 'at', p.created_at, 'bytes', p.bytes,
                              'state', case when p.arrived_at is null then 'uploading' else 'ready' end)
$$;

-- What the group has in with a recording or a link, the newest. No row: nothing.
create function fv.sound_in(p_ask fv.sound_call) returns setof fv.handin
language sql stable set search_path = '' as $$
    select h.* from fv.handin h
     where h.assessment_id = (p_ask.work).id and h.student_id = any (p_ask.members) and h.gone_at is null
       and num_nonnulls(h.recording, h.link) > 0
     order by h.version desc, h.created_at desc, h.id limit 1
$$;

-- What a student was asked to do again and hasn't had back since: open, sent, grading, or returned with nothing said of it.
create function fv.asked_again(p_student uuid, p_work uuid) returns text
language sql stable set search_path = '' as $$
    select r->>'state' from fv.revision_of(p_student, p_work) r where r->>'isDone' = 'false'
$$;

-- Whether the parts are held as they are: the recording is in, and nobody in the group was asked to do it again.
create function fv.is_sound_held(p_ask fv.sound_call) returns boolean
language sql stable set search_path = '' as $$
    select exists (select 1 from fv.handin h where h.assessment_id = (p_ask.work).id and h.student_id = any (p_ask.members)
                      and h.gone_at is null and h.recording is not null)
       and not exists (select 1 from unnest(p_ask.members) m where fv.asked_again(m, (p_ask.work).id) = 'open')
$$;

create function fv.is_sound_begun(p_ask fv.sound_call) returns boolean
language sql stable set search_path = '' as $$
    select exists (select 1 from unnest(p_ask.members) m where fv.is_begun(m, (p_ask.work).id))
$$;

create function fv.can_sound_unsend(p_ask fv.sound_call, p_in fv.handin) returns boolean
language sql stable set search_path = '' as $$
    select p_in.id is not null and p_ask.refusal is null and p_ask.is_open
       and case when p_in.version > 1 then fv.asked_again(p_in.student_id, p_in.assessment_id) is not distinct from 'sent'
                else not fv.is_sound_begun(p_ask) end
$$;

-- none, draft, sent, returned or revise.
create function fv.sound_stands(p_ask fv.sound_call, p_in fv.handin) returns text
language sql stable set search_path = '' as $$
    select case when p_in.id is null then case when exists (select 1 from fv.sound_parts(p_ask)) then 'draft' else 'none' end
                when r.state = 'open' then 'revise' when r.state in ('sent', 'grading') then 'sent'
                when exists (select 1 from fv.mark_return g where g.student_id = (p_ask.visit).student
                                and g.assessment_id = (p_ask.work).id and g.returned_at is not null) then 'returned'
                else 'sent' end
      from (select fv.asked_again((p_ask.visit).student, (p_ask.work).id) as state) r
$$;

create function fv.sound_settings(p_ask fv.sound_call) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object('takes_recording', 'recording' = any ((p_ask.work).takes), 'takes_link', 'link' = any ((p_ask.work).takes),
                              'open', p_ask.refusal is null and p_ask.is_open, 'closes_on', p_ask.closes, 'late_now', p_ask.is_late,
                              'self_groups', (p_ask.work).self_groups, 'self_group_max', (p_ask.work).self_group_max)
$$;

create function student_submit.rec(p_session text, p_student uuid, p_work uuid, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _ask fv.sound_call := fv.sound_ask(p_session, p_student, p_work, false);
    _in  fv.handin;
begin
    if _ask.error is not null then return fv.no(_ask.error); end if;
    select * into _in from fv.sound_in(_ask);
    return jsonb_build_object(
        'ok', true, 'assessment_id', p_work, 'me', p_student,
        'parts', (select coalesce(jsonb_agg(fv.sound_part_seen(p) order by p.position, p.created_at, p.id), '[]') from fv.sound_parts(_ask) p),
        'members', (select coalesce(jsonb_agg(jsonb_build_object(
                               'id', m, 'name', fv.called(m), 'initials', left(fv.called(m), 1) || coalesce(left(btrim(p.last_name), 1), ''))
                             order by n), '[]')
                      from unnest(_ask.members) with ordinality x (m, n)
                      join fv.student s on s.id = m join fv.person p on p.id = s.person_id),
        'status', fv.sound_stands(_ask, _in), 'sent_at', coalesce(_in.recording, _in.link)->'at',
        'sent_by', coalesce(_in.recording, _in.link)->'by', 'can_unsend', fv.can_sound_unsend(_ask, _in),
        'revise', case when fv.sound_stands(_ask, _in) = 'revise' then (
            select jsonb_build_object('revise_by', r->'reviseBy', 'what_to_fix', r->'whatToFix') from fv.revision_of(p_student, p_work) r) end,
        'link', case when _in.link is not null then jsonb_build_object('url', _in.link->'url', 'at', _in.link->'at') end,
        'transcript', case when _in.recording->>'transcript' is not null then _in.recording->'transcript' || '{"by": "students"}' end,
        'target_ms', (_ask.work).recording_minutes * 60000, 'target_per', (_ask.work).recording_per,
        'settings', fv.sound_settings(_ask));
end;
$$;

-- Every piece of work on the page that takes a recording or a link.
create function student_submit.rec_list(p_session text, p_student uuid, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _v   fv.visit := fv.visit_of(p_session, p_student);
    _id  uuid;
    _ask fv.sound_call;
    _in  fv.handin;
    _all jsonb := '[]';
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    for _id in select a.id from fv.assessment a
                where a.class_id = _v.class and a.takes && array['recording', 'link'] and fv.is_listed(a, p_student, _v.today)
                order by a.assigned nulls first, a.position, a.created_at, a.id loop
        _ask := fv.sound_ask(p_session, p_student, _id, false);
        _in := null;
        select * into _in from fv.sound_in(_ask);
        _all := _all || jsonb_build_object(
            'assessment_id', _id,
            'settings', fv.sound_settings(_ask) || jsonb_build_object('minutes', (_ask.work).recording_minutes, 'per', (_ask.work).recording_per),
            'summary', (select jsonb_build_object(
                                   'status', fv.sound_stands(_ask, _in), 'parts', count(*), 'ms', coalesce(sum(fv.kept_ms(p.keep)), 0),
                                   'last_at', max(p.updated_at),
                                   'new_from_partner', count(*) filter (where p.student_id <> p_student and p.created_at > coalesce(
                                       (select max(o.updated_at) from fv.recording_part o where o.student_id = p_student
                                                                                          and o.assessment_id = _id), '-infinity')))
                          from fv.sound_parts(_ask) p));
    end loop;
    return jsonb_build_object('ok', true, 'recordings', _all);
end;
$$;

-- What each part that has arrived is stored as, those that were sent too, even one deleted since.
create function student_submit.rec_links(p_session text, p_student uuid, p_work uuid, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _ask fv.sound_call := fv.sound_ask(p_session, p_student, p_work, false);
begin
    if _ask.error is not null then return fv.no(_ask.error); end if;
    return jsonb_build_object('ok', true, 'bucket', 'student-audio', 'parts', (
        select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'mime', x.type, 'file', x.file,
                                                     'path', concat_ws('/', (_ask.visit).class, p_work, x.by, x.file))), '[]')
          from (select p.id, p.type, p.student_id as by, coalesce(p.plays, p.id) as file from fv.sound_parts(_ask) p where p.arrived_at is not null
                union
                select (f.audio->>'part')::uuid, f.type, (f.audio->>'by')::uuid, f.stored_as
                  from fv.sound_in(_ask) h join fv.file f on f.handin_id = h.id and f.kind = 'audio' and f.gone_at is null) x));
end;
$$;

-- What the teacher said at a moment of it, once it is returned, with this student's own level on each row they said it of.
create function student_submit.rec_feedback(p_session text, p_student uuid, p_work uuid, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _ask    fv.sound_call := fv.sound_ask(p_session, p_student, p_work, false);
    _in     uuid;
    _said   jsonb;
    _levels jsonb;
begin
    if _ask.error is not null then return fv.no(_ask.error); end if;
    select id into _in from fv.sound_in(_ask);
    select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'at', m.given->'at', 'crit', fv.row_here(fv.rubric_of(_ask.work), m.given->>'criterion'), 'text', m.given->'text',
                                                 'mark', coalesce(m.given->'isMark', 'false')) order by (m.given->>'at')::integer, m.id), '[]')
      into _said from fv.markup m where m.handin_id = _in and m.given ? 'at';
    if _in is null or not fv.sees_marks(p_student, _ask.work) or _said = '[]' and fv.class_holds((_ask.visit).class) and not exists (
        select 1 from fv.mark_return g where g.student_id = p_student and g.assessment_id = p_work and g.returned_at is not null) then
        return '{"ok": true, "returned": false, "comments": [], "criteria": []}';
    end if;
    _levels := fv.grade_given(p_student, _ask.work)->'grade'->'criteria';
    return jsonb_build_object('ok', true, 'returned', true, 'comments', _said, 'criteria', (
        select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'level', _levels->c.id::text->'value',
                                                     'modifier', _levels->c.id::text->'modifier') order by c.position, c.id), '[]')
          from fv.criterion c where c.rubric_id = fv.rubric_of(_ask.work) and c.gone_at is null
           and exists (select 1 from jsonb_array_elements(_said) x where x->>'crit' = c.id::text)));
end;
$$;

grant execute on function student_submit.rec(text, uuid, uuid, text), student_submit.rec_list(text, uuid, text),
    student_submit.rec_links(text, uuid, uuid, text), student_submit.rec_feedback(text, uuid, uuid, text) to fv_student_submit;
