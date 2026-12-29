-- One edit of a change. Answers null when it stands, else why it was passed over: 'gone' (the student, the work or the
-- row is no longer there) or 'older' (something newer stands). Neither is an error.
create function fv.mark_land(p_change fv.change, p_edit jsonb) returns text
language plpgsql set search_path = '' as $$
declare
    _p fv.mark_part := fv.mark_from(p_change.class_id, p_edit);
begin
    if not fv.mark_is_here(_p) then return 'gone'; end if;
    -- Asked to do again what has been taken back since.
    if _p.part = 'revision' and _p.put is not null and exists (
        select 1 from fv.mark_return g where g.student_id = _p.student_id and g.assessment_id = _p.assessment_id
           and g.taken_back_at > p_change.made_at) then
        return 'older';
    end if;
    _p.made_at   := p_change.made_at;
    _p.change_id := p_change.id;
    _p.number    := p_change.number;
    -- Two edits of one part in one change: the last is the one meant.
    delete from fv.mark_line l
     where l.change_id = _p.change_id and l.student_id = _p.student_id and l.assessment_id = _p.assessment_id
       and l.part = _p.part and l.criterion_id is not distinct from _p.criterion_id
       and l.competency_id is not distinct from _p.competency_id
       and l.checkbox_id is not distinct from _p.checkbox_id and l.period is not distinct from _p.period
       and l.try_id is not distinct from _p.try_id and l.question_id is not distinct from _p.question_id;
    insert into fv.mark_line select _p.*;
    perform fv.mark_restand(_p);
    if _p.part in ('cleared', 'cleared_all') then return null; end if;
    return (select 'older' from fv.mark_part m
             where m.student_id = _p.student_id and m.assessment_id = _p.assessment_id and m.part = _p.part
               and m.criterion_id is not distinct from _p.criterion_id
               and m.competency_id is not distinct from _p.competency_id
               and m.checkbox_id is not distinct from _p.checkbox_id and m.period is not distinct from _p.period
               and m.try_id is not distinct from _p.try_id and m.question_id is not distinct from _p.question_id
               and m.change_id <> _p.change_id);
end;
$$;

-- Withdraws the change this one undoes. If that was itself an Undo, what it had withdrawn stands again, and so on back.
create function fv.mark_undo(p_change fv.change) returns void
language plpgsql set search_path = '' as $$
declare
    _id      uuid    := p_change.undoes;
    _is_undone boolean := true;
    _line    fv.mark_line;
    _part    fv.mark_part;
begin
    while _id is not null loop
        update fv.change set is_withdrawn = _is_undone where id = _id and class_id = p_change.class_id;
        for _line in select * from fv.mark_line where change_id = _id and class_id = p_change.class_id loop
            _part := _line;
            _part.change_id := p_change.id;
            _part.number    := p_change.number;
            if fv.mark_is_here(_part) then perform fv.mark_restand(_part); end if;
        end loop;
        perform fv.things_resettle(p_change, _id);
        select undoes into _id from fv.change where id = _id and class_id = p_change.class_id;
        _is_undone := not _is_undone;
    end loop;
end;
$$;
