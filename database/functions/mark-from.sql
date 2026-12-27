-- One edit, from the shape a device sends to a row. A value of the wrong kind raises, or stops at the table's checks.
create function fv.mark_from(p_class uuid, p_edit jsonb) returns fv.mark_part
language plpgsql stable set search_path = '' as $$
declare
    _p    fv.mark_part;
    _put  jsonb := nullif(p_edit->'put', 'null');
    _kind text  := jsonb_typeof(_put);
    _want text;
begin
    _p.class_id      := p_class;
    _p.student_id := (p_edit->>'student')::uuid;
    _p.assessment_id := (p_edit->>'work')::uuid;
    _p.part          := p_edit->>'part';
    _p.criterion_id  := (p_edit->>'criterion')::uuid;
    _p.competency_id := (p_edit->>'competency')::uuid;
    _p.checkbox_id   := (p_edit->>'checkbox')::uuid;
    _p.period        := p_edit->>'period';
    _p.try_id        := (p_edit->>'try')::uuid;
    _p.question_id   := (p_edit->>'question')::uuid;
    if _put is null then return _p; end if;

    _want := case when _p.part in ('score', 'level', 'assessed', 'review', 'remark', 'quiz', 'wrote', 'revision')
                       then 'object' when _p.part = 'reading' then 'array'
                  when _p.part in ('tick', 'separate', 'cleared', 'cleared_all') then 'boolean' else 'string' end;
    if _kind <> _want then
        raise exception 'a % is not a %', _kind, _p.part using errcode = '22023';
    end if;
    case _p.part
        when 'score' then
            _p.points   := (_put->>'points')::numeric;
            _p.out_of   := (_put->>'outOf')::numeric;
            _p.complete := (_put->>'complete')::boolean;
            if num_nonnulls(_p.points, _p.complete) <> 1 then
                raise exception 'a score is points or complete' using errcode = '22023';
            end if;
        when 'level' then
            _p.level := (_put->>'level')::smallint;
            _p.sign  := (_put->>'sign')::smallint;
            if num_nulls(_p.level, _p.sign) > 0 then
                raise exception 'a level has a level and a sign' using errcode = '22023';
            end if;
        when 'status' then _p.status := _put #>> '{}';
        when 'assessed', 'review', 'remark', 'quiz', 'wrote', 'revision', 'writeOn' then _p.put := _put;
        when 'reading' then
            select array_agg((x.n)::integer order by x.i) into _p.reading
              from jsonb_array_elements_text(_put) with ordinality x (n, i);
        when 'tick', 'separate', 'cleared', 'cleared_all' then _p.is_on := nullif((_put #>> '{}')::boolean, false);
        else _p.words := case when btrim(_put #>> '{}') <> '' then _put #>> '{}' end;
    end case;
    return _p;
end;
$$;

-- Whether the student, the assessment and what the part is about are all still in the class.
create function fv.mark_is_here(p fv.mark_part) returns boolean
language sql stable set search_path = '' as $$
    select exists (select 1 from fv.student x where x.id = p.student_id and x.class_id = p.class_id)
       and exists (select 1 from fv.assessment x where x.id = p.assessment_id and x.class_id = p.class_id)
       and (p.criterion_id is null
            or exists (select 1 from fv.criterion x where x.id = p.criterion_id and x.class_id = p.class_id))
       and (p.competency_id is null
            or exists (select 1 from fv.competency x where x.id = p.competency_id and x.class_id = p.class_id))
       and (p.checkbox_id is null
            or exists (select 1 from fv.checkbox x where x.id = p.checkbox_id and x.class_id = p.class_id))
       and (p.try_id is null
            or exists (select 1 from fv.try x where x.id = p.try_id and x.class_id = p.class_id))
       and (p.question_id is null
            or exists (select 1 from fv.question x where x.id = p.question_id and x.class_id = p.class_id))
$$;

-- Whether a Clear of this kind empties this part. A Clear never touches a tick or a reading.
create function fv.mark_clears(p_clear text, p_part text) returns boolean
language sql immutable set search_path = '' as $$
    select p_part in ('score', 'level', 'line', 'beyond', 'own')
        or p_clear = 'cleared_all' and p_part in ('status', 'comment', 'note')
$$;
