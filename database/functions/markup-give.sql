-- A Return gives a student the marks on their work as they are now, those rubbed out too. What was marked after it was
-- pressed waits for the next one. For nulls, everyone in a class that holds nothing back is given all there is.
create function fv.markup_give(p_change fv.change, p_student uuid, p_assessment uuid) returns void
language sql set search_path = '' as $$
    update fv.markup m
       set given = case when m.gone_at is null then m.put end, given_at = clock_timestamp(), number = p_change.number
      from fv.handin h
     where h.id = m.handin_id and m.class_id = p_change.class_id and not m.is_given
       and (p_student is null
            or h.student_id = p_student and h.assessment_id = p_assessment
               and not exists (select 1 from fv.field_line l join fv.change c on c.id = l.change_id and not c.is_withdrawn
                                where l.id = m.id and l.made_at > p_change.made_at))
$$;

-- Whether the student has marks on their work, or was asked to do it again, with or without a grade.
create function fv.is_sent_back(p_student uuid, p_assessment uuid) returns boolean
language sql stable set search_path = '' as $$
    select exists (select 1 from fv.markup m join fv.handin h on h.id = m.handin_id
                    where h.student_id = p_student and h.assessment_id = p_assessment and m.was_given)
        or exists (select 1 from fv.mark_part m where m.student_id = p_student and m.assessment_id = p_assessment
                      and m.part = 'revision' and m.put is not null)
$$;

-- With a Take Back: what the student was asked to do again is off, unless it was done and returned already.
create function fv.revision_cancel(p_change fv.change, p fv.mark_part) returns void
language plpgsql set search_path = '' as $$
declare
    _p fv.mark_part;
begin
    select * into _p from fv.mark_part m
     where m.student_id = p.student_id and m.assessment_id = p.assessment_id and m.part = 'revision'
       and m.put->>'isDone' = 'false';
    if not found then return; end if;
    _p.put       := null;
    _p.made_at   := p_change.made_at;
    _p.change_id := p_change.id;
    _p.number    := p_change.number;
    insert into fv.mark_line select _p.* on conflict do nothing;
    perform fv.mark_stand(_p);
end;
$$;
