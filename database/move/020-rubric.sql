-- The levels of a rubric that has its own, the lowest first.
create or replace function fv_move.levels(p_scale jsonb) returns jsonb
language sql immutable set search_path = '' as $$
    select jsonb_agg(jsonb_build_object('k', l->'k', 'name', l->'name', 'level', l->'level', 'sign', coalesce(l->'mod', '0'))
                     order by i)
      from jsonb_array_elements(p_scale) with ordinality x (l, i)
$$;

-- A rubric deleted lately moves as deleted. Its work still names it, so putting it back brings both.
create or replace function fv_move.rubrics(p_class uuid) returns void
language sql set search_path = '' as $$
    insert into fv.rubric (id, class_id, name, style, levels, competencies, comments, copy_group, position, gone_at, number)
    select r.id, r.course_id, r.name, r.style, fv_move.levels(r.scale),
           array(select x.tag_id from public.rubric_tag x join public.tag t on t.id = x.tag_id
                  where x.rubric_id = r.id order by t.display_order, t.label, t.id),
           array(select jsonb_array_elements_text(r.overall_comments)), r.copy_group,
           row_number() over (order by r.created_at, r.id) - 1, r.deleted_at, fv_move.turn(p_class)
      from public.rubric r where r.course_id = p_class
        on conflict do nothing;

    insert into fv.criterion (id, class_id, rubric_id, name, words, points, weight, competencies, comments, is_each,
                              position, number)
    select c.id, r.course_id, r.id, c.name,
           (select coalesce(jsonb_object_agg(level, said), '{}')
              from (values ('1', c.level_1_descriptor), ('2', c.level_2_descriptor), ('3', c.level_3_descriptor),
                           ('4', c.level_4_descriptor), ('5', c.level_5_descriptor), ('6', c.level_6_descriptor)) w (level, said)
             where said <> ''),
           case when r.scale is null and (c.level_1_value, c.level_2_value, c.level_3_value, c.level_4_value) <> (1, 2, 3, 4)
                then jsonb_build_object('1', c.level_1_value, '2', c.level_2_value, '3', c.level_3_value, '4', c.level_4_value) end,
           c.weight,
           array(select x.tag_id from public.criterion_tag x join public.tag t on t.id = x.tag_id
                  where x.criterion_id = c.id order by t.display_order, t.label, t.id),
           c.comments, c.grade_individually,
           row_number() over (partition by r.id order by c.display_order, c.id) - 1, fv_move.turn(p_class)
      from public.criterion c join public.rubric r on r.id = c.rubric_id where r.course_id = p_class
        on conflict do nothing;

    insert into fv.checkbox (id, class_id, criterion_id, level, label, position, number)
    select k.id, r.course_id, c.id, k.level, k.label,
           row_number() over (partition by c.id order by k.display_order, k.id) - 1, fv_move.turn(p_class)
      from public.criterion_check k join public.criterion c on c.id = k.criterion_id join public.rubric r on r.id = c.rubric_id
     where r.course_id = p_class
        on conflict do nothing;
$$;
