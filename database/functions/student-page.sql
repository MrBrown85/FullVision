-- What a student's page is built from: the class, its work and what was given back to this student. My Learning comes too
-- when their Show Overall Grade is on (functions/student-learning.sql).
create function fv.page_rubric(p fv.rubric) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object(
        'id', p.id, 'name', p.name, 'style', p.style,
        'scale', (select jsonb_agg(l - 'sign' || jsonb_build_object('mod', l->'sign') order by n)
                    from jsonb_array_elements(p.levels) with ordinality x (l, n)),
        'criteria', coalesce((
            select jsonb_agg(jsonb_build_object(
                       'id', r.id, 'name', r.name, 'weight', r.weight,
                       'tag_ids', fv.competencies_of(p.class_id, r.competencies),
                       'checks', coalesce((
                           select jsonb_agg(jsonb_build_object('id', b.id, 'level', b.level, 'label', b.label)
                                            order by b.level, b.position, b.id)
                             from fv.checkbox b where b.criterion_id = r.id and b.gone_at is null), '[]'))
                       || (select jsonb_object_agg('level_' || n || '_descriptor', r.words->n::text) from generate_series(1, 6) n)
                       || (select jsonb_object_agg('level_' || n || '_value', coalesce(r.points->n::text, to_jsonb(n)))
                             from generate_series(1, 4) n) order by r.position, r.id)
              from fv.criterion r where r.rubric_id = p.id and r.gone_at is null), '[]'))
$$;

-- The Ministry's seven, in its order.
create function fv.core_named(p_core text[]) returns jsonb
language sql immutable set search_path = '' as $$
    select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name) order by x.n), '[]')
      from (values (1, 'COM', 'Communicating'), (2, 'COL', 'Collaborating'), (3, 'CT', 'Creative Thinking'),
                   (4, 'CRT', 'Critical & Reflective Thinking'), (5, 'PPI', 'Personal & Cultural Identity'),
                   (6, 'PAR', 'Personal Awareness & Responsibility'),
                   (7, 'SAR', 'Social Awareness & Responsibility')) x (n, id, name)
     where x.id = any (p_core)
$$;

-- On pair or group work, the rows marked for this student alone: those graded for each of them, and any they were marked
-- apart from their group on. {} when there are none, or they are in no group, or apart from it on the whole work.
create function fv.rows_alone(p_student uuid, p fv.assessment) returns jsonb
language sql stable set search_path = '' as $$
    with mine as (
        select r.id from fv.criterion r
         where r.rubric_id = fv.rubric_of(p) and r.gone_at is null and coalesce(r.copy_of, r.id) = any (p.each_student || array(
             select m.criterion_id from fv.mark_part m
              where m.student_id = p_student and m.assessment_id = p.id and m.part = 'separate' and m.is_on))
        union
        select c.id from fv.competency c
         where c.class_id = p.class_id and c.gone_at is null and c.id = any (p.each_student || array(
             select m.competency_id from fv.mark_part m
              where m.student_id = p_student and m.assessment_id = p.id and m.part = 'separate' and m.is_on)))
    select coalesce(jsonb_build_object('row_owner', jsonb_build_object('mine', jsonb_agg(id order by id))), '{}')
      from mine
     where p.scoring = 'levels' and p_student <> all (p.left_out)
       and exists (select 1 from fv.groups_on(p) g where p_student = any (g.members))
       and not exists (select 1 from fv.mark_part m where m.student_id = p_student and m.assessment_id = p.id
                          and m.part = 'separate' and m.is_on and num_nonnulls(m.criterion_id, m.competency_id) = 0)
    having count(*) > 0
$$;

-- With My Learning, two things a returned grade counts by come too: the day work with no date was first graded, and their own
-- total on work marked Missing since. Nothing of a grade not returned: not even that there is one.
create function fv.page_work(p_student uuid, p fv.assessment, p_class fv.class) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object(
               'id', p.id, 'title', p.title, 'date', p.assigned, 'due_date', p.due, 'score_mode', case p.scoring
                   when 'levels' then 'proficiency' when 'reading' then 'dibels' else p.scoring end,
               'max_points', p.max_points, 'weight', p.factor, 'students_see_factored', p.shows_factored,
               'quiz_dropped_points', (select sum(q.points) from fv.question q
                                        where q.assessment_id = p.id and q.gone_at is null and q.for_everyone = 'dropped'),
               'rubric_id', fv.rubric_of(p), 'created_at', p.created_at,
               'tag_ids', fv.competencies_of(p.class_id, p.competencies), 'description', nullif(p.description, ''),
               'module_name', (select u.name from fv.unit u where u.id = p.unit_id and u.gone_at is null),
               'category_name', k.name,
               -- What its type counts for in the grade, only where a percent would be true.
               'category_percent', case when p.scoring = 'reading' then null when k.weight = 0 then 0
                   when p_class.grading_style in ('letter', 'both') and 100 = (
                       select sum(w.weight) from fv.category w where w.class_id = p.class_id and w.gone_at is null) then k.weight end,
               'core_competencies', fv.core_named(p.core), 'resources', fv.page_handouts(p.id))
           || case when p_class.show_overall then jsonb_build_object('category_id', k.id) || (
                  select coalesce(jsonb_strip_nulls(jsonb_build_object(
                             'first_graded_on', case when s.status is distinct from 'missing' and exists (
                                                         select 1 from jsonb_array_elements(g.given) t where t->>'part' in ('score', 'level'))
                                                     then fv.mark_first_day(p_student, p.id) end,
                             'missing_out_of', case when s.status = 'missing' and p.scoring = 'points' then (
                                                        select (t->'put'->>'outOf')::numeric from jsonb_array_elements(g.given) t
                                                         where t->>'part' = 'score' limit 1) end)), '{}')
                    from (select fv.status_of(p_student, p.id) as status) s
                    left join fv.mark_return g on g.student_id = p_student and g.assessment_id = p.id
                                              and g.returned_at is not null and p.scoring <> 'reading')
                  else '{}' end
           || fv.grade_given(p_student, p) || coalesce(fv.rows_alone(p_student, p), '{}')
      from (select 1) one left join fv.category k on k.id = p.category_id and k.gone_at is null
$$;

create function student_submit.page(p_session text, p_student uuid, p_address text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
    _v     fv.visit := fv.visit_of(p_session, p_student);
    _class fv.class;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    select * into _class from fv.class where id = _v.class;
    -- This student's own Show Overall Grade, or the class's.
    _class.show_overall := coalesce((select show_overall from fv.student where id = p_student), _class.show_overall);
    return jsonb_build_object(
        'ok', true, 'v', 1, 'expires_at', null,
        'student', jsonb_build_object('enrollment_id', p_student, 'first_name', fv.called(p_student)),
        'course', jsonb_build_object('name', _class.name, 'block', _class.block, 'grading_system', _class.grading_style,
                                     'grading_scale', _class.scale, 'level_order', _class.level_order,
                                     'round_percent', _class.round_percent),
        'classes', fv.session_classes(_v.session),
        'tags', (select coalesce(jsonb_object_agg(c.id, jsonb_build_object('label', c.name, 'code', c.code, 'i_can', c.i_can)), '{}')
                   from fv.competency c where c.class_id = _class.id and c.gone_at is null),
        'rubrics', (select coalesce(jsonb_agg(fv.page_rubric(r) order by r.id), '[]') from fv.rubric r
                     where r.class_id = _class.id and exists (
                         select 1 from fv.assessment a where fv.rubric_of(a) = r.id and a.class_id = _class.id
                            and fv.is_listed(a, p_student, _v.today))),
        'assessments', (select coalesce(jsonb_agg(fv.page_work(p_student, a, _class)
                                                  order by a.assigned nulls first, a.position, a.created_at, a.id), '[]')
                          from fv.assessment a where a.class_id = _class.id and fv.is_listed(a, p_student, _v.today)))
        || case when _class.show_overall
                then jsonb_build_object('show_my_learning', true, 'learning', fv.page_learning(p_student, _class, _v.today))
                else '{}' end;
end;
$$;

-- The pieces a student opened, for Updated and What Changed.
create function student_submit.seen(p_session text, p_student uuid, p_works uuid[], p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _v      fv.visit := fv.visit_of(p_session, p_student);
    _number bigint;
    _seen   integer;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    _number := fv.class_turn(_v.class);
    insert into fv.mark_return as g (class_id, student_id, assessment_id, seen_at, change_id, number)
    select _v.class, p_student, a.id, clock_timestamp(), gen_random_uuid(), _number from fv.assessment a
     where a.class_id = _v.class and a.id = any (p_works) and a.scoring <> 'reading'
       and a.gone_at is null and (p_student <> all (a.left_out) or fv.is_listed(a, p_student, _v.today)) order by a.id
        on conflict (student_id, assessment_id) do update set seen_at = excluded.seen_at, number = excluded.number;
    get diagnostics _seen = row_count;
    return jsonb_build_object('ok', true, 'seen', _seen);
end;
$$;

grant execute on function student_submit.page(text, uuid, text), student_submit.seen(text, uuid, uuid[], text)
    to fv_student_submit;
