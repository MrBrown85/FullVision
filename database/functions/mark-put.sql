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

create function fv.mark_json(p fv.mark_part) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object('student', p.enrollment_id, 'work', p.assessment_id, 'part', p.part,
                              'put', fv.mark_put(p), 'madeAt', p.made_at, 'by', p.change_id, 'number', p.number)
           || fv.mark_about(p)
$$;
