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

-- A report's words and the rest, where nobody has written on it on the new side since it moved.
create or replace function fv_move.late_reports(p_class uuid) returns integer
language plpgsql set search_path = '' as $$
declare
    _untouched uuid[] := array(select r.id from fv.report r join fv.change c on c.class_id = r.class_id and c.number = r.number
                                where r.class_id = p_class and c.outcome ? 'moved');
    _was       jsonb := (select coalesce(jsonb_object_agg(r.id, to_jsonb(r)), '{}') from fv.report r where r.class_id = p_class);
begin
    delete from fv.report where id = any (_untouched);
    perform fv_move.reports(p_class);
    -- One that came back the same keeps the number it had: nothing about it is new.
    update fv.report r set number = (_was->(r.id::text)->>'number')::bigint
     where r.id = any (_untouched) and to_jsonb(r) - 'number' = (_was->(r.id::text)) - 'number';
    return (select count(*) from fv.report r where r.class_id = p_class and r.number = fv_move.turn(p_class));
end;
$$;

-- Brings over what is late, in one transaction. Answers with how much; then fv_move.missing says what it can't bring by itself:
-- a thing that was there when the class moved and was changed since (a new due date, a name), for someone to look at.
create or replace function fv_move.late(p_class uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare
    _teacher uuid := (select teacher_id from public.course where id = p_class);
    _stops   text := (select string_agg(s.found || ' ' || s.what, '; ') from fv_move.stops(p_class) s);
    _things  bigint;
    _marks   integer;
    _reports integer;
    _files   bigint;
begin
    if not exists (select 1 from fv.class where id = p_class) then raise exception 'this class has not moved'; end if;
    if _stops is not null then raise exception 'not brought over: %', _stops; end if;
    perform fv.class_turn(p_class), fv.class_turn(_teacher);
    insert into fv.change (id, class_id, number, device_id, made_by, made_at, outcome)
    values (gen_random_uuid(), p_class, fv_move.turn(p_class), gen_random_uuid(), _teacher, now(), '{"moved": "late"}');
    perform fv_move.teacher(_teacher), fv_move.own(_teacher), fv_move.map(p_class), fv_move.rubrics(p_class), fv_move.students(p_class),
            fv_move.cards(p_class), fv_move.work(p_class), fv_move.notes(p_class), fv_move.forms(p_class), fv_move.bulletins(p_class),
            fv_move.quizzes(p_class);
    _marks := fv_move.late_marks(p_class);
    perform fv.mark_return_on_save((select c from fv.change c where c.id = fv_move.change_of(p_class)));
    perform fv_move.returns(p_class);
    -- Work handed in late waits for its files to be copied (scripts/copy-class-files.mjs). The marks don't.
    _files := (select count(*) from fv_move.to_copy(p_class) c where not exists (select 1 from fv_move.stored s where (s.bucket, s.path) = (c.bucket, c.path)));
    if _files = 0 then perform fv_move.handins(p_class), fv_move.markups(p_class), fv_move.under_way(p_class); end if;
    _reports := fv_move.late_reports(p_class);
    _things := (select count(*) from fv.assessment where class_id = p_class and number = fv_move.turn(p_class))
             + (select count(*) from fv.student where class_id = p_class and number = fv_move.turn(p_class))
             + (select count(*) from fv.observation where class_id = p_class and number = fv_move.turn(p_class))
             + (select count(*) from fv.handin where class_id = p_class and number = fv_move.turn(p_class));
    return jsonb_build_object('marks', _marks, 'reports', _reports, 'things', _things);
end;
$$;
