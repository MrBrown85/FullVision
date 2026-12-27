-- A recording saved as it is made (fv.take), so one cut off, by a dead battery or a closed page, can be gone on with.

-- What has come of it, read from the bucket and never from what a device says.
create function fv.take_pieces(p fv.take) returns table (seq integer, bytes integer, at timestamptz)
language sql stable set search_path = '' as $$
    select x.seq::integer, greatest(1, least(coalesce((o.metadata->>'size')::bigint, 0), 262144))::integer, o.created_at
      from storage.objects o, lateral (select substr(o.name, length(fv.take_folder(p)) + 1) as seq) x
     where o.bucket_id = 'student-takes' and o.archived_at is null and not o.is_delete_marker
       and o.name >= fv.take_folder(p) collate "C" and o.name < (left(fv.take_folder(p), -1) || '0') collate "C"
       and x.seq ~ '^(0|[1-9][0-9]{0,2}|10[0-9]{2})$'
$$;

-- A student's own, one that had a piece in the last 30 days. No row: there is none.
create function fv.takes_of(p_student uuid) returns setof fv.take
language sql stable set search_path = '' as $$
    select t.* from fv.take t
     where t.student_id = p_student
       and greatest(t.started_at, (select max(x.at) from fv.take_pieces(t) x)) > now() - interval '30 days'
$$;

-- pieces: how many there are with none missing before them, which is all that can be joined. A piece whose length was never
-- told is ten seconds, as devices make them. elsewhere: another device is recording it now.
create function fv.take_seen(p fv.take, p_device text) returns jsonb
language sql stable set search_path = '' as $$
    with come as (select x.*, row_number() over (order by x.seq) as n from fv.take_pieces(p) x)
    select jsonb_build_object(
        'take_id', p.id, 'assessment_id', p.assessment_id, 'mime', p.type, 'started_at', p.started_at, 'last_at', max(at),
        'pieces', count(*) filter (where seq = n - 1), 'landed', count(*), 'bytes', coalesce(sum(bytes), 0),
        'ms', coalesce(sum(coalesce(nullif(p.lengths[n], 0), 10000)) filter (where seq = n - 1), 0),
        'elsewhere', coalesce(max(at) > now() - interval '60 seconds', false) and p.device <> p_device) from come
$$;

-- p_take: the device's own id for it. One the student has already is replaced only when the device names it, and never while
-- another device is recording it.
create function student_submit.rec_take_start(p_session text, p_student uuid, p_work uuid, p_type text, p_take uuid, p_replaces uuid,
                                              p_device text, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _ask fv.sound_call := fv.sound_ask(p_session, p_student, p_work, true);
    _t   fv.take;
    _no  jsonb;
begin
    if _ask.error is not null then return fv.no(_ask.error); end if;
    select * into _t from fv.take where id = p_take;
    if _t.id is not null then
        if (_t.student_id, _t.assessment_id, _t.type) <> (p_student, p_work, p_type) then return fv.no('not_found'); end if;
        return jsonb_build_object('ok', true, 'replayed', true, 'take', fv.take_seen(_t, p_device));
    end if;
    -- Its pieces are to be cleared from the bucket, so new ones by the same names would go with them.
    if exists (select 1 from fv.file_to_remove where file_id = p_take) then return fv.no('gone'); end if;
    _no := coalesce(fv.sound_refused(_ask, 'recording'), case when fv.is_sound_held(_ask) then fv.no('already_sent') end);
    if _no is not null then return _no; end if;
    select * into _t from fv.takes_of(p_student) t where t.assessment_id = p_work;
    if _t.id is not null then
        if _t.device <> p_device and greatest(_t.started_at, (select max(x.at) from fv.take_pieces(_t) x)) > now() - interval '60 seconds' then
            return fv.no('elsewhere');
        end if;
        if p_replaces is distinct from _t.id then
            return fv.no('take_exists', jsonb_build_object('take_id', _t.id, 'started_at', _t.started_at));
        end if;
    end if;
    _no := fv.card_may((_ask.visit).card, 'recording', 600);
    if _no is not null then return _no; end if;
    delete from fv.take where student_id = p_student and assessment_id = p_work;
    insert into fv.take (id, class_id, student_id, assessment_id, type, device)
    values (p_take, (_ask.visit).class, p_student, p_work, p_type, p_device) returning * into _t;
    return jsonb_build_object('ok', true, 'replayed', false, 'take', fv.take_seen(_t, p_device));
end;
$$;

-- What a student put up in the last hour, or still may by the names they were given (a link to put a file up lasts two hours).
create function fv.take_hour(p_student uuid) returns numeric
language sql stable set search_path = '' as $$
    select coalesce((select sum(x.bytes) from fv.take t, fv.take_pieces(t) x where t.student_id = p_student and x.at > now() - interval '1 hour'), 0)
         + coalesce((select sum(262144::bigint * greatest(0, t.named - (select count(*) from fv.take_pieces(t)))) from fv.take t
                      where t.student_id = p_student and t.named_at > now() - interval '2 hours 10 minutes'), 0)
         + coalesce((select sum(p.bytes) from fv.recording_part p
                      where p.student_id = p_student and p.plays is null and p.created_at > now() - interval '1 hour'), 0)
$$;

-- Names for the next pieces, and which came. p_lengths: [[piece, ms], …] of those sent since it last asked. One that began goes
-- on though its piece of work has closed since.
create function student_submit.rec_take_links(p_session text, p_student uuid, p_take uuid, p_from integer, p_count integer, p_lengths jsonb,
                                              p_device text, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _v    fv.visit  := fv.visit_of(p_session, p_student, true);
    _top  integer   := least(p_from + p_count, 1100);
    _t    fv.take;
    _no   jsonb;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    perform 1 from fv.take where id = p_take for update;
    select * into _t from fv.takes_of(p_student) t where t.id = p_take;
    if _t.id is null then return fv.no('gone'); end if;
    _no := fv.card_may(_v.card, 'recording', 600);
    if _no is not null then return _no; end if;
    if p_count > 0 and _top > _t.named and fv.take_hour(p_student) + 262144::bigint * (_top - _t.named) > 1073741824 then
        return fv.no('too_many', '{"retry_after_s": 600}');
    end if;
    update fv.take
       set lengths = (select coalesce(array_agg(coalesce((select (x->>1)::integer from jsonb_array_elements(p_lengths) x where (x->>0)::integer = n - 1
                                                           limit 1), _t.lengths[n], 0) order by n), '{}')
                        from generate_series(1, greatest(cardinality(_t.lengths),
                                 (select max((x->>0)::integer) + 1 from jsonb_array_elements(p_lengths) x))) n),
           named = case when p_count > 0 then greatest(named, _top) else named end,
           named_at = case when p_count > 0 and p_from < 1100 then now() else named_at end, device = p_device
     where id = _t.id returning * into _t;
    return jsonb_build_object(
        'ok', true, 'bucket', 'student-takes', 'take', fv.take_seen(_t, p_device),
        'paths', (select coalesce(jsonb_agg(jsonb_build_object('seq', n, 'path', fv.take_folder(_t) || n) order by n), '[]')
                    from generate_series(p_from, _top - 1) n where p_count > 0),
        'landed', (select coalesce(jsonb_agg(jsonb_build_array(x.seq, x.bytes) order by x.seq), '[]') from fv.take_pieces(_t) x
                    where x.seq >= p_from and x.seq < p_from + greatest(p_count, 1)));
end;
$$;

create function student_submit.rec_take_list(p_session text, p_student uuid, p_work uuid, p_device text, p_address text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
    _v fv.visit := fv.visit_of(p_session, p_student);
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    return jsonb_build_object('ok', true, 'takes', (
        select coalesce(jsonb_agg(fv.take_seen(t, p_device) order by t.started_at, t.id), '[]')
          from fv.takes_of(p_student) t join fv.assessment a on a.id = t.assessment_id and a.gone_at is null
         where p_work is null or t.assessment_id = p_work));
end;
$$;

-- The pieces that came, from p_from, 200 at a time, for whoever recorded them.
create function student_submit.rec_take_read(p_session text, p_student uuid, p_take uuid, p_from integer, p_device text, p_address text)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
    _v fv.visit := fv.visit_of(p_session, p_student);
    _t fv.take;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    select * into _t from fv.takes_of(p_student) t where t.id = p_take;
    if _t.id is null then return fv.no('gone'); end if;
    return jsonb_build_object('ok', true, 'bucket', 'student-takes', 'take', fv.take_seen(_t, p_device)) || (
        select jsonb_build_object(
                   'pieces', coalesce(jsonb_agg(jsonb_build_object('seq', x.seq, 'bytes', x.bytes, 'path', fv.take_folder(_t) || x.seq) order by x.seq)
                                          filter (where x.n <= 200), '[]'),
                   'more', count(*) > 200)
          from (select p.*, row_number() over (order by p.seq) as n from fv.take_pieces(_t) p where p.seq >= p_from) x);
end;
$$;

create function student_submit.rec_take_drop(p_session text, p_student uuid, p_take uuid, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _v fv.visit := fv.visit_of(p_session, p_student, true);
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    delete from fv.take where id = p_take and student_id = p_student;
    return jsonb_build_object('ok', true, 'dropped', found);
end;
$$;

grant execute on function student_submit.rec_take_start(text, uuid, uuid, text, uuid, uuid, text, text),
    student_submit.rec_take_links(text, uuid, uuid, integer, integer, jsonb, text, text),
    student_submit.rec_take_list(text, uuid, uuid, text, text), student_submit.rec_take_read(text, uuid, uuid, integer, text, text),
    student_submit.rec_take_drop(text, uuid, uuid, text) to fv_student_submit;
