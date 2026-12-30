-- What reached today's tables after a class moved: a device that had saves waiting sends them there as it always has. Each part of
-- a mark is brought over with the time it was really made, so the newer stands, wherever it was given; one that is the same as
-- when it moved is left alone, so it can't cover what was typed on the new side since. Run again, it brings what is new since.
create or replace function fv_move.late_marks(p_class uuid) returns integer
language plpgsql set search_path = '' as $$
declare
    _change uuid := fv_move.change_of(p_class);
    _count  integer := 0;
    _p      fv.mark_part;
begin
    for _p in
        select p.* from (
            select student, work, part, about, put, made_at from fv_move.marks_now(p_class)
            union all
            select e.student, e.work, e.part, e.about, null, e.made_at from fv_move.marks_emptied(p_class) e
             where not exists (select 1 from fv_move.marks_now(p_class) n where (n.student, n.work, n.part, n.about) = (e.student, e.work, e.part, e.about))
            union all
            select m.enrollment_id, a.id, case m.part when 'all' then 'cleared_all' else 'cleared' end, '{}', 'true', m.changed_at
              from public.mark_change m join public.assessment a on a.id = m.assessment_id
             where a.course_id = p_class and m.part in ('all', 'marks')) m
         cross join lateral fv_move.part(p_class, _change,
                   jsonb_build_object('student', m.student, 'work', m.work, 'part', m.part, 'put', m.put) || m.about, m.made_at) p
         where exists (select 1 from fv.student s where s.id = m.student) and exists (select 1 from fv.assessment a where a.id = m.work)
         order by p.made_at
    loop
        continue when exists (
            select 1 from (
                select l.* from fv.mark_line l join fv.change c on c.id = l.change_id and c.outcome ? 'moved'
                 where l.student_id = _p.student_id and l.assessment_id = _p.assessment_id and l.part = _p.part
                   and l.criterion_id is not distinct from _p.criterion_id and l.competency_id is not distinct from _p.competency_id
                   and l.checkbox_id is not distinct from _p.checkbox_id and l.period is not distinct from _p.period
                   and l.try_id is not distinct from _p.try_id and l.question_id is not distinct from _p.question_id
                 order by l.made_at desc limit 1) was
             where case when _p.part like 'cleared%' then was.made_at >= _p.made_at
                        else fv.mark_put(was::fv.mark_part) is not distinct from fv.mark_put(_p) end);
        -- On the new side already: it is what stands, as when it came from there (290-keep.sql), or was brought over before.
        -- One older than what stands is still kept in the mark's history.
        continue when case when _p.part like 'cleared%' then exists (
                select 1 from fv.mark_line l where l.student_id = _p.student_id and l.assessment_id = _p.assessment_id and l.part = _p.part and l.made_at >= _p.made_at)
            else exists (
                select 1 from fv.mark_part m where m.student_id = _p.student_id and m.assessment_id = _p.assessment_id and m.part = _p.part
                   and m.criterion_id is not distinct from _p.criterion_id and m.competency_id is not distinct from _p.competency_id
                   and m.checkbox_id is not distinct from _p.checkbox_id and m.period is not distinct from _p.period
                   and m.try_id is not distinct from _p.try_id and m.question_id is not distinct from _p.question_id
                   and fv.mark_put(m) is not distinct from fv.mark_put(_p))
              or exists (
                select 1 from fv.mark_line l where l.student_id = _p.student_id and l.assessment_id = _p.assessment_id and l.part = _p.part
                   and l.criterion_id is not distinct from _p.criterion_id and l.competency_id is not distinct from _p.competency_id
                   and l.checkbox_id is not distinct from _p.checkbox_id and l.period is not distinct from _p.period
                   and l.try_id is not distinct from _p.try_id and l.question_id is not distinct from _p.question_id
                   and l.made_at >= _p.made_at and fv.mark_put(row(l.*)::fv.mark_part) is not distinct from fv.mark_put(_p)) end;
        -- What was deleted there with its competency or its row looks emptied at the moment it was made. A clear is later than the mark.
        continue when fv.mark_put(_p) is null and exists (
            select 1 from fv.mark_part m where m.student_id = _p.student_id and m.assessment_id = _p.assessment_id and m.part = _p.part
               and m.criterion_id is not distinct from _p.criterion_id and m.competency_id is not distinct from _p.competency_id
               and m.checkbox_id is not distinct from _p.checkbox_id and m.period is not distinct from _p.period
               and m.try_id is not distinct from _p.try_id and m.question_id is not distinct from _p.question_id and m.made_at >= _p.made_at);
        -- With them gone there, today's side falls back on a level of the whole piece. Here they still stand, and so does what they have.
        continue when _p.part = 'level' and _p.criterion_id is null and not exists (
                select 1 from public.tag_score t where (t.enrollment_id, t.assessment_id, t.tag_id) = (_p.student_id, _p.assessment_id, _p.competency_id))
            and exists (select 1 from fv.assessment a where a.id = _p.assessment_id and (a.rubric_id is not null or exists (
                select 1 from unnest(a.competencies) c join fv_move.agreed g on (g.class_id, g.thing, g.id) = (p_class, 'competency', c)
                 where not exists (select 1 from public.tag t where t.id = c))));
        -- Never there, and nothing now.
        continue when fv.mark_put(_p) is null and not exists (select 1 from fv.mark_part m where m.student_id = _p.student_id
                                                                 and m.assessment_id = _p.assessment_id and m.part = _p.part);
        insert into fv.mark_line select _p.*;
        perform fv.mark_restand(_p);
        _count := _count + 1;
    end loop;
    return _count;
end;
$$;

-- How many things carry the number of this turn: made or changed by it.
create or replace function fv_move.turned(p_class uuid) returns bigint
language plpgsql stable set search_path = '' as $$
declare
    _thing text;
    _some  bigint;
    _count bigint := (select count(*) from fv.class where id = p_class and number = fv_move.turn(p_class));
begin
    for _thing in select distinct f.thing from fv.field f where f.thing not in ('class', 'person', 'report') loop
        execute format('select count(*) from fv.%I where class_id = $1 and number = $2', _thing) into _some using p_class, fv_move.turn(p_class);
        _count := _count + _some;
    end loop;
    return _count;
end;
$$;

-- A teacher's own things that are in no class: new ones, and what was changed of the others.
create or replace function fv_move.late_own(p_teacher uuid) returns bigint
language plpgsql set search_path = '' as $$
begin
    perform fv.class_turn(p_teacher), fv_move.own(p_teacher), fv_move.take(p_teacher);
    return fv_move.turned(p_teacher);
end;
$$;

drop function if exists fv_move.late_reports(uuid);

-- Brings over what is late, in one transaction: what is new on today's side, then what was changed there. Answers with how much.
create or replace function fv_move.late(p_class uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare
    _teacher uuid := (select teacher_id from public.course where id = p_class);
    _stops   text := (select string_agg(s.found || ' ' || s.what, '; ') from fv_move.stops(p_class) s);
    _own     bigint;
    _marks   integer;
    _reports integer;
begin
    if not exists (select 1 from fv.class where id = p_class) then raise exception 'this class has not moved'; end if;
    if _stops is not null then raise exception 'not brought over: %', _stops; end if;
    perform fv_move.teacher(_teacher), fv.class_turn(p_class);
    _own := fv_move.late_own(_teacher);
    insert into fv.change (id, class_id, number, device_id, made_by, made_at, outcome)
    values (gen_random_uuid(), p_class, fv_move.turn(p_class), gen_random_uuid(), _teacher, now(), '{"moved": "late"}');
    perform fv_move.map(p_class), fv_move.rubrics(p_class), fv_move.students(p_class), fv_move.cards(p_class), fv_move.work(p_class),
            fv_move.notes(p_class), fv_move.forms(p_class), fv_move.bulletins(p_class), fv_move.quizzes(p_class), fv_move.reports(p_class);
    perform fv_move.take(p_class);
    _marks := fv_move.late_marks(p_class);
    perform fv.mark_return_on_save((select c from fv.change c where c.id = fv_move.change_of(p_class)));
    perform fv_move.returns(p_class);
    -- A file waits to be copied (scripts/copy-class-files.mjs), with what came with it (090-handin.sql). Nothing else does.
    perform fv_move.handins(p_class), fv_move.markups(p_class), fv_move.under_way(p_class);
    _reports := (select count(*) from fv.report where class_id = p_class and number = fv_move.turn(p_class));
    return jsonb_build_object('marks', _marks, 'reports', _reports, 'things', _own + fv_move.turned(p_class));
end;
$$;
