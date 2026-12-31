-- A course's competencies as the page has them: each a section holding itself. Null: those in none, or in one since deleted.
create function fv.page_competencies(p_class uuid, p_course uuid) returns jsonb
language sql stable set search_path = '' as $$
    select coalesce(jsonb_agg(jsonb_build_object(
               'id', c.id, 'name', coalesce(c.heading, c.name), 'display_order', c.position, 'competency_group_id', f.id,
               'tags', jsonb_build_array(jsonb_build_object(
                   'id', c.id, 'code', c.code, 'label', c.name, 'i_can_text', c.words, 'i_can_statements', c.i_can,
                   'bank_id', c.bank_id, 'display_order', 0))) order by c.position, coalesce(c.heading, c.name)), '[]')
      from fv.competency c left join fv.folder f on f.id = c.folder_id and f.gone_at is null
      left join fv.course k on k.id = c.course_id and k.gone_at is null
     where c.class_id = p_class and k.id is not distinct from p_course and c.gone_at is null
$$;

-- My Learning: what the page needs to work out a student's own grade as their teacher's screens do (shared/calc.ts). Of a
-- level the teacher set by hand, the level and its day, never the reason.
create function fv.page_learning(p_student uuid, p_class fv.class, p_today date) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object(
        'course', jsonb_build_object(
            'grading_system', p_class.grading_style, 'calc_method', p_class.method, 'decay_weight', p_class.decay,
            'recent_score_limit', p_class.recent_limit, 'grading_scale', p_class.scale, 'category_weights', p_class.type_weights,
            'round_percent', p_class.round_percent, 'level_order', p_class.level_order, 'timezone', p_class.time_zone,
            'reporting_terms', (select jsonb_agg(jsonb_build_object('ordinal', t->'number', 'name', t->'name',
                                                                    'starts_on', t->'starts', 'ends_on', t->'ends') order by n)
                                  from jsonb_array_elements(p_class.terms) with ordinality x (t, n)),
            'folders_count_as_one', p_class.folders_as_one, 'courses_count_equally', p_class.courses_equal,
            'grade_level', p_class.grade_level),
        'rubric_tags', (select coalesce(jsonb_object_agg(r.id, w.tags), '{}') from fv.rubric r
                         cross join lateral (select fv.competencies_of(p_class.id, r.competencies) as tags) w
                         where r.class_id = p_class.id and w.tags <> '[]' and exists (
                             select 1 from fv.assessment a where a.class_id = p_class.id and fv.rubric_of(a) = r.id
                                and fv.is_listed(a, p_student, p_today))),
        'categories', (select coalesce(jsonb_agg(jsonb_build_object(
                                  'id', k.id, 'name', k.name, 'weight', k.weight, 'display_order', k.position,
                                  'calc_mode', k.counting) order by k.position, k.id), '[]')
                         from fv.category k where k.class_id = p_class.id and k.gone_at is null),
        'section_overrides', (select coalesce(jsonb_object_agg(o.competency_id, jsonb_build_object(
                                         'level', o.level->'level', 'date', o.level->'at')), '{}')
                                from fv.progress o where o.student_id = p_student and o.gone_at is null and o.level is not null),
        'competency_groups', (select coalesce(jsonb_agg(jsonb_build_object(
                                         'id', f.id, 'name', f.name, 'color', f.colour, 'display_order', f.position,
                                         'counts_as_one', f.is_one) order by f.position, f.name), '[]')
                                from fv.folder f where f.class_id = p_class.id and f.gone_at is null),
        'subjects', (select coalesce(jsonb_agg(jsonb_build_object(
                                'id', c.id, 'name', c.name, 'display_order', c.position,
                                'sections', fv.page_competencies(p_class.id, c.id)) order by c.position, c.name), '[]')
                       from fv.course c where c.class_id = p_class.id and c.gone_at is null)
                    || case when fv.page_competencies(p_class.id, null) = '[]' then '[]' else jsonb_build_array(jsonb_build_object(
                           'id', p_class.id, 'name', p_class.name, 'display_order', 999, 'no_course', true,
                           'sections', fv.page_competencies(p_class.id, null))) end)
$$;
