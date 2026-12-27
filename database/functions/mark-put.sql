-- One part's value as a device reads and writes it. Null: empty.
create function fv.mark_put(p fv.mark_part) returns jsonb
language sql immutable set search_path = '' as $$
    select case
        when p.points is not null then jsonb_build_object('points', p.points, 'outOf', p.out_of)
        when p.complete is not null then jsonb_build_object('complete', p.complete)
        when p.level is not null then jsonb_build_object('level', p.level, 'sign', p.sign)
        else coalesce(p.put, to_jsonb(p.status), to_jsonb(p.words), to_jsonb(p.is_on), to_jsonb(p.reading))
    end
$$;

-- What the part is about, as a device names it: a criterion, a competency, a checkbox, a period, a question of a try, or
-- nothing.
create function fv.mark_about(p fv.mark_part) returns jsonb
language sql immutable set search_path = '' as $$
    select jsonb_strip_nulls(jsonb_build_object('criterion', p.criterion_id, 'competency', p.competency_id,
                                                'checkbox', p.checkbox_id, 'period', p.period,
                                                'try', p.try_id, 'question', p.question_id))
$$;

-- On work with no date, the day a grade was first given: it counts from then, and stays there. Null: the work has a date.
create function fv.mark_first_day(p_student uuid, p_assessment uuid) returns date
language sql stable set search_path = '' as $$
    select (min(l.made_at) at time zone fv.zone(c.time_zone))::date
      from fv.assessment a join fv.class c on c.id = a.class_id
      join fv.mark_line l on l.assessment_id = a.id and l.student_id = p_student and l.part in ('score', 'level')
     where a.id = p_assessment and a.assigned is null group by c.time_zone
$$;

-- Rows as a device takes them, gathered by mark so a year's marks stay small to send. A part with no put is empty.
create function fv.marks_since(p_class uuid, p_since bigint) returns jsonb
language sql stable set search_path = '' as $$
    select coalesce(jsonb_agg(x.mark), '[]') from (
        select jsonb_strip_nulls(jsonb_build_object('firstDay', fv.mark_first_day(m.student_id, m.assessment_id)))
               || jsonb_build_object('student', m.student_id, 'work', m.assessment_id, 'parts', jsonb_agg(
                   jsonb_strip_nulls(jsonb_build_object('part', m.part, 'put', fv.mark_put(m))) || fv.mark_about(m)
                   order by m.part, m.criterion_id, m.competency_id, m.checkbox_id, m.period, m.question_id)) as mark
          from fv.mark_part m
         -- The whole class needs no empty parts: a device that holds nothing has nothing to empty.
         where m.class_id = p_class and m.number > coalesce(p_since, -1)
           and (p_since is not null or fv.mark_put(m) is not null)
         group by m.student_id, m.assessment_id) x
$$;
