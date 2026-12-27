-- One part's value as a device reads and writes it. Null: empty.
create function fv.mark_put(p fv.mark_part) returns jsonb
language sql immutable set search_path = '' as $$
    select case
        when p.points is not null then jsonb_build_object('points', p.points, 'outOf', p.out_of)
        when p.complete is not null then jsonb_build_object('complete', p.complete)
        when p.level is not null then jsonb_build_object('level', p.level, 'sign', p.sign)
        else coalesce(to_jsonb(p.status), to_jsonb(p.words), to_jsonb(p.is_on), to_jsonb(p.reading))
    end
$$;

-- What the part is about, as a device names it: a criterion, a competency, a checkbox, a period, or nothing.
create function fv.mark_about(p fv.mark_part) returns jsonb
language sql immutable set search_path = '' as $$
    select jsonb_strip_nulls(jsonb_build_object('criterion', p.criterion_id, 'competency', p.competency_id,
                                                'checkbox', p.checkbox_id, 'period', p.period))
$$;

-- Rows as a device takes them, gathered by mark so a year's marks stay small to send. A part with no put is empty.
create function fv.marks_since(p_class uuid, p_since bigint) returns jsonb
language sql stable set search_path = '' as $$
    select coalesce(jsonb_agg(x.mark), '[]') from (
        select jsonb_build_object('student', m.enrollment_id, 'work', m.assessment_id, 'parts', jsonb_agg(
                   jsonb_strip_nulls(jsonb_build_object('part', m.part, 'put', fv.mark_put(m))) || fv.mark_about(m)
                   order by m.part, m.criterion_id, m.competency_id, m.checkbox_id, m.period)) as mark
          from fv.mark_part m
         -- The whole class needs no empty parts: a device that holds nothing has nothing to empty.
         where m.class_id = p_class and m.number > coalesce(p_since, -1)
           and (p_since is not null or fv.mark_put(m) is not null)
         group by m.enrollment_id, m.assessment_id) x
$$;
