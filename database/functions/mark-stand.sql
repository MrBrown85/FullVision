-- The one rule for a mark, and the one place a part is written: the newest line that is not withdrawn stands, unless a
-- standing Clear that covers it is newer; then the part is empty. p names the part, and carries the change and number
-- this is done for. The caller holds the class's lock.
create function fv.mark_stand(p fv.mark_part) returns void
language plpgsql set search_path = '' as $$
declare
    _top   fv.mark_line;
    _clear fv.mark_line;
    _now   fv.mark_part;
begin
    select l.* into _top from fv.mark_line l join fv.change c on c.id = l.change_id and not c.is_withdrawn
     where l.student_id = p.student_id and l.assessment_id = p.assessment_id and l.part = p.part
       and l.criterion_id is not distinct from p.criterion_id and l.competency_id is not distinct from p.competency_id
       and l.checkbox_id is not distinct from p.checkbox_id and l.period is not distinct from p.period
       and l.try_id is not distinct from p.try_id and l.question_id is not distinct from p.question_id
     order by l.made_at desc, l.change_id desc limit 1;
    select l.* into _clear from fv.mark_line l join fv.change c on c.id = l.change_id and not c.is_withdrawn
     where l.student_id = p.student_id and l.assessment_id = p.assessment_id
       and l.part in ('cleared', 'cleared_all') and l.is_on and fv.mark_clears(l.part, p.part)
     order by l.made_at desc, l.change_id desc limit 1;

    _now := _top;
    if _top.change_id is null or (_clear.made_at, _clear.change_id) > (_top.made_at, _top.change_id) then
        -- Empty, for a Clear or because every line of it was undone.
        _now := fv.mark_named(p);
        _now.made_at   := coalesce(_clear.made_at, '-infinity');
        _now.change_id := coalesce(_clear.change_id, p.change_id);
    end if;
    _now.number := p.number;
    insert into fv.mark_part select _now.*
    on conflict (student_id, assessment_id, part, criterion_id, competency_id, checkbox_id, period, try_id,
                 question_id) do update
       set points = excluded.points, out_of = excluded.out_of, complete = excluded.complete, status = excluded.status,
           level = excluded.level, sign = excluded.sign, words = excluded.words, is_on = excluded.is_on,
           reading = excluded.reading, put = excluded.put, made_at = excluded.made_at, change_id = excluded.change_id,
           number = excluded.number;
end;
$$;

-- The same after a change to a line: that part, or for a Clear every part it covers.
create function fv.mark_restand(p fv.mark_part) returns void
language plpgsql set search_path = '' as $$
declare
    _each fv.mark_part;
begin
    if p.part not in ('cleared', 'cleared_all') then
        perform fv.mark_stand(p);
        return;
    end if;
    for _each in
        select * from fv.mark_part m
         where m.student_id = p.student_id and m.assessment_id = p.assessment_id and fv.mark_clears(p.part, m.part)
    loop
        _each.change_id := p.change_id;
        _each.number    := p.number;
        perform fv.mark_stand(_each);
    end loop;
end;
$$;

-- Which part a row is, with nothing in it.
create function fv.mark_named(p fv.mark_part) returns fv.mark_part
language plpgsql immutable set search_path = '' as $$
declare
    _p fv.mark_part;
begin
    _p.class_id      := p.class_id;
    _p.student_id := p.student_id;
    _p.assessment_id := p.assessment_id;
    _p.part          := p.part;
    _p.criterion_id  := p.criterion_id;
    _p.competency_id := p.competency_id;
    _p.checkbox_id   := p.checkbox_id;
    _p.period        := p.period;
    _p.try_id        := p.try_id;
    _p.question_id   := p.question_id;
    return _p;
end;
$$;
