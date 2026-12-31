-- Whether a student is ever given this part. Not the Note for the Report, which is the teacher's; nor the status, which
-- they see as it is; nor a reading, which is a record and never returned.
create function fv.mark_is_given(p_part text) returns boolean
language sql immutable set search_path = '' as $$
    select p_part in ('score', 'level', 'line', 'beyond', 'own', 'tick', 'comment', 'quiz', 'remark')
$$;

-- What a student would be given now. Of the notes on a quiz's answers, those on the try that was confirmed, and never one
-- only for the teacher. Null: there is nothing to give.
create function fv.mark_copy(p_enrollment uuid, p_assessment uuid) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_agg(jsonb_build_object('part', m.part, 'put', fv.mark_put(m)) || fv.mark_about(m)
                     order by m.part, m.criterion_id, m.competency_id, m.checkbox_id, m.question_id)
      from fv.mark_part m
      left join fv.mark_part q on q.student_id = m.student_id and q.assessment_id = m.assessment_id and q.part = 'quiz'
     where m.student_id = p_enrollment and m.assessment_id = p_assessment and fv.mark_put(m) is not null
       and fv.mark_is_given(m.part)
       and (m.part <> 'remark' or q.put->>'try' = m.try_id::text and m.put->>'onlyMe' = 'false')
$$;

-- Whether the class keeps grades back until its teacher returns them.
create function fv.class_holds(p_class uuid) returns boolean
language sql stable set search_path = '' as $$
    select student_page and returns is not distinct from 'on_return' from fv.class where id = p_class
$$;

-- Return, or Take Back, for one student. Answers why it was passed over, or null.
create function fv.mark_return_press(p_change fv.change, p_edit jsonb) returns text
language plpgsql set search_path = '' as $$
declare
    _p   fv.mark_part := fv.mark_from(p_change.class_id, p_edit - 'put' - 'part');
    _g   fv.mark_return;
    _now jsonb;
begin
    if not fv.mark_is_here(_p) then return 'gone'; end if;
    if jsonb_typeof(p_edit->'put') is distinct from 'boolean' then
        raise exception 'a return is true or false' using errcode = '22023';
    end if;
    if not fv.class_holds(p_change.class_id) then return 'not held'; end if;
    select * into _g from fv.mark_return g
     where g.student_id = _p.student_id and g.assessment_id = _p.assessment_id;
    if (_g.pressed_at, _g.change_id) > (p_change.made_at, p_change.id) then return 'older'; end if;

    _g.class_id      := _p.class_id;
    _g.student_id := _p.student_id;
    _g.assessment_id := _p.assessment_id;
    if (p_edit->>'put')::boolean then
        -- Something typed after the press was never looked at by whoever pressed it: it stays a Draft.
        if exists (select 1 from fv.mark_part m
                    where m.student_id = _p.student_id and m.assessment_id = _p.assessment_id
                      and m.made_at > p_change.made_at and fv.mark_is_given(m.part)) then
            return 'changed since';
        end if;
        _g := fv.mark_give(_g, fv.mark_copy(_p.student_id, _p.assessment_id), true);
        perform fv.markup_give(p_change, _p.student_id, _p.assessment_id);
    else
        if _g.taken_back_at is not null
           or _g.given is null and not fv.is_sent_back(_p.student_id, _p.assessment_id) then
            return 'not returned';
        end if;
        _g.before        := _g.given;
        _g.given         := null;
        _g.returned_at   := null;
        _g.updated_at    := null;
        _g.taken_back_at := p_change.made_at;
        perform fv.revision_cancel(p_change, _p);
        -- Whoever took it back saw a class that holds grades: a setting made before that and sent later can't undo it.
        perform fv.field_base(_p.class_id, 'class', _p.class_id, fv.thing_row(_p.class_id, 'class', _p.class_id),
                              array['studentPage', 'returns']);
        insert into fv.field_line (class_id, change_id, made_at, thing, id, field, put)
        values (_p.class_id, p_change.id, p_change.made_at, 'class', _p.class_id, 'studentPage', 'true'),
               (_p.class_id, p_change.id, p_change.made_at, 'class', _p.class_id, 'returns', '"on_return"')
            on conflict do nothing;
    end if;
    _g.pressed_at := p_change.made_at;
    perform fv.mark_return_write(_g, p_change);
    return null;
end;
$$;

-- Gives the student a copy. p_always: a Return, which shows any change as Updated; a save shows one only when the student
-- had looked at the grade it replaces.
create function fv.mark_give(p fv.mark_return, p_copy jsonb, p_always boolean) returns fv.mark_return
language plpgsql set search_path = '' as $$
declare
    _g   fv.mark_return := p;
    _had jsonb          := coalesce(p.given, case when p.taken_back_at is not null then p.before end);
begin
    _g.taken_back_at := null;
    if p.given is not distinct from p_copy and p.given is not null then return _g; end if;
    _g.given       := p_copy;
    _g.returned_at := case when p_copy is not null then clock_timestamp() end;
    if p_copy is null or _had is null or _had = p_copy then
        _g.before     := null;
        _g.updated_at := null;
    elsif p_always or p.seen_at >= p.returned_at then
        _g.before     := _had;
        _g.updated_at := clock_timestamp();
    elsif p.before = p_copy then
        _g.before     := null;
        _g.updated_at := null;
    elsif p.before is not null then
        _g.updated_at := clock_timestamp();
    end if;
    return _g;
end;
$$;

create function fv.mark_return_write(p fv.mark_return, p_change fv.change) returns void
language plpgsql set search_path = '' as $$
begin
    p.change_id  := p_change.id;
    p.number     := p_change.number;
    p.pressed_at := coalesce(p.pressed_at, '-infinity');
    p.note       := (select m.words from fv.mark_part m
                      where m.student_id = p.student_id and m.assessment_id = p.assessment_id and m.part = 'note');
    insert into fv.mark_return select p.*
    on conflict (student_id, assessment_id) do update
       set given = excluded.given, before = excluded.before, returned_at = excluded.returned_at,
           updated_at = excluded.updated_at, taken_back_at = excluded.taken_back_at,
           pressed_at = excluded.pressed_at, change_id = excluded.change_id, number = excluded.number,
           note = excluded.note;
end;
$$;

-- A class that stops holding grades back gives every one it held, as a Return would.
create function fv.mark_return_all(p_change fv.change) returns void
language plpgsql set search_path = '' as $$
declare
    _each record;
    _g    fv.mark_return;
    _copy jsonb;
begin
    perform fv.markup_give(p_change, null, null);
    for _each in
        select distinct m.student_id as student, m.assessment_id as work from fv.mark_part m
          join fv.assessment a on a.id = m.assessment_id and a.scoring <> 'reading' where m.class_id = p_change.class_id
    loop
        select * into _g from fv.mark_return g where g.student_id = _each.student and g.assessment_id = _each.work;
        _copy := fv.mark_copy(_each.student, _each.work);
        continue when _g.given is not distinct from _copy and _g.taken_back_at is null;
        _g.class_id      := p_change.class_id;
        _g.student_id := _each.student;
        _g.assessment_id := _each.work;
        _g := fv.mark_give(_g, _copy, true);
        _g.pressed_at := greatest(_g.pressed_at, p_change.made_at);
        perform fv.mark_return_write(_g, p_change);
    end loop;
end;
$$;

-- In a class that doesn't hold grades, every mark a change touched is given at once.
create function fv.mark_return_on_save(p_change fv.change) returns void
language plpgsql set search_path = '' as $$
declare
    _touched record;
    _g       fv.mark_return;
begin
    if fv.class_holds(p_change.class_id) then return; end if;
    if exists (select 1 from fv.markup where class_id = p_change.class_id and number = p_change.number) then
        perform fv.markup_give(p_change, null, null);
    end if;
    for _touched in
        select distinct m.student_id as student, m.assessment_id as work from fv.mark_part m
          join fv.assessment a on a.id = m.assessment_id and a.scoring <> 'reading'
         where m.class_id = p_change.class_id and m.number = p_change.number
           and fv.mark_is_given(m.part)
    loop
        select * into _g from fv.mark_return g
         where g.student_id = _touched.student and g.assessment_id = _touched.work;
        _g.class_id      := p_change.class_id;
        _g.student_id := _touched.student;
        _g.assessment_id := _touched.work;
        _g := fv.mark_give(_g, fv.mark_copy(_touched.student, _touched.work), _g.taken_back_at is not null);
        _g.pressed_at := greatest(_g.pressed_at, p_change.made_at);
        perform fv.mark_return_write(_g, p_change);
    end loop;
end;
$$;

-- A Note for the Report typed while the student has the grade as it is now goes with that grade.
create function fv.mark_return_note(p_change fv.change) returns void
language sql set search_path = '' as $$
    update fv.mark_return g set note = m.words, number = p_change.number
      from fv.mark_part m
     where m.class_id = p_change.class_id and m.number = p_change.number and m.part = 'note'
       and g.student_id = m.student_id and g.assessment_id = m.assessment_id
       and g.given = fv.mark_copy(g.student_id, g.assessment_id)
$$;

-- Work given a rubric: the levels on its competencies go on the rubric's rows (layer/assessments.ts), and what a student was
-- given goes there with them, or it would leave their page. Nothing is returned, and nothing they have is changed. A row is only
-- added where they have none, with what they already have on the first of its competencies that has a level, as the save itself
-- carries it, and only while it stands because this change (or the one it redoes) wrote it. An Undo takes it off again once the
-- row is off the work. Anything else that differs leaves the whole mark as it was. So it is the same grade, returned the same
-- day, and not Updated.
create function fv.mark_return_follow(p_change fv.change) returns void
language sql set search_path = '' as $$
    with recursive undone(id, undoes) as (
        select p_change.id, p_change.undoes
        union all select c.id, c.undoes from fv.change c join undone u on c.id = u.undoes where c.class_id = p_change.class_id
    ), touched as (
        select m.student_id, m.assessment_id, a.rubric_id, jsonb_object_agg(m.part || m.criterion_id, true) as rows
          from fv.mark_part m join fv.assessment a on a.id = m.assessment_id
         where m.class_id = p_change.class_id and m.number = p_change.number and m.criterion_id is not null
           and m.change_id in (select id from undone)
           and exists (select 1 from fv.field_line l join undone u on u.id = l.change_id
                        where l.thing = 'assessment' and l.field = 'rubric' and l.id = m.assessment_id)
         group by m.student_id, m.assessment_id, a.rubric_id
    ), now as (
        select t.*, fv.mark_copy(t.student_id, t.assessment_id) as copy from touched t
    )
    update fv.mark_return g set given = n.copy, number = p_change.number
      from now n
     where g.student_id = n.student_id and g.assessment_id = n.assessment_id and n.copy is distinct from g.given
       and g.given is not null and n.copy is not null
       and not exists (
           select 1 from ((select t, true from jsonb_array_elements(n.copy) t
                           except select t, true from jsonb_array_elements(g.given) t)
                          union all
                          (select t, false from jsonb_array_elements(g.given) t
                           except select t, false from jsonb_array_elements(n.copy) t)) d(t, is_new)
            where not coalesce(n.rows ? ((t->>'part') || (t->>'criterion')), false)
               or not case when is_new then
                      not exists (select 1 from jsonb_array_elements(g.given) had
                                   where had->>'part' = t->>'part' and had->>'criterion' = t->>'criterion')
                      and exists (select 1 from fv.criterion r, jsonb_array_elements(g.given) had
                                   where r.rubric_id = n.rubric_id and r.gone_at is null
                                     and coalesce(r.copy_of, r.id)::text = t->>'criterion'
                                     and had->>'part' = t->>'part' and had->'put' = t->'put'
                                     and had->>'competency' = (
                                         select x.id::text from unnest(r.competencies) with ordinality x(id, place)
                                          where exists (select 1 from jsonb_array_elements(g.given) l
                                                         where l->>'part' = 'level' and l->>'competency' = x.id::text)
                                          order by x.place limit 1))
                      else p_change.undoes is not null
                      and exists (select 1 from jsonb_array_elements(g.given) had
                                   where had->>'part' = t->>'part' and had->'put' = t->'put' and had ? 'competency')
                      and not exists (select 1 from fv.criterion r
                                       where r.rubric_id = n.rubric_id and r.gone_at is null
                                         and coalesce(r.copy_of, r.id)::text = t->>'criterion') end)
$$;

create function fv.returns_since(p_class uuid, p_since bigint) returns jsonb
language sql stable set search_path = '' as $$
    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
               'student', g.student_id, 'work', g.assessment_id, 'given', g.given, 'before', g.before,
               'returnedAt', g.returned_at, 'updatedAt', g.updated_at, 'seenAt', g.seen_at,
               'takenBackAt', g.taken_back_at, 'note', g.note))), '[]')
      from fv.mark_return g
     where g.class_id = p_class and g.number > coalesce(p_since, -1)
$$;
