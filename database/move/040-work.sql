create or replace function fv_move.takes(a public.assessment) returns text[]
language sql immutable set search_path = '' as $$
    select case when a.students_send = 'nothing' then '{}' else array_remove(array[
        case when a.takes_photos then 'photos' end, case when a.students_send = 'photos_files' then 'files' end,
        case when a.takes_writing then 'writing' end, case when a.takes_recording then 'recording' end,
        case when a.takes_link then 'link' end], null) end
$$;

create or replace function fv_move.quiz(q public.quiz) returns jsonb
language sql immutable set search_path = '' as $$
    select case when q.assessment_id is not null then jsonb_build_object(
        'shufflesQuestions', q.shuffle_questions, 'shufflesChoices', q.shuffle_choices, 'tries', q.tries,
        'counts', q.counts, 'shows', q.shows, 'showsTotal', q.add_total, 'afterDue', q.after_due,
        'openUntil', q.accept_until, 'corrections', case q.corrections when 'none' then 'nothing' else q.corrections end) end
$$;

create or replace function fv_move.ids(p jsonb) returns uuid[]
language sql immutable set search_path = '' as $$
    select array(select value::uuid from jsonb_array_elements_text(case when jsonb_typeof(p) = 'array' then p else '[]' end)
                  where pg_input_is_valid(value, 'uuid'))
$$;

-- The teacher's own pairs or groups. Today lists students' own with them, as it last wrote them (synced); those move as teams.
create or replace function fv_move.teachers_groups(a public.assessment) returns jsonb
language sql stable set search_path = '' as $$
    select case when a.collab_mode in ('pairs', 'groups') then (
        select coalesce(jsonb_agg(g order by i), '[]') from jsonb_array_elements(case when jsonb_typeof(a.collab_config->a.collab_mode) = 'array'
                                                                                      then a.collab_config->a.collab_mode else '[]' end) with ordinality x (g, i)
         where not exists (select 1 from public.assessment_team t where t.assessment_id = a.id and t.synced @> g and t.synced <@ g)) end
$$;

-- Work deleted lately moves as deleted. A rubric deleted lately is still its rubric, as nothing took it off (020-rubric.sql).
create or replace function fv_move.work(p_class uuid) returns void
language sql set search_path = '' as $$
    insert into fv.assessment (id, class_id, title, description, category_id, unit_id, assigned, due, is_draft, position,
                               copy_group, scoring, max_points, rubric_id, competencies, core, kind, factor, shows_factored,
                               way, groups, group_count, left_out, each_student, self_groups, self_group_max, takes,
                               recording_minutes, recording_per, after_due, accept_until, group_work, shows_markup, quiz,
                               fixes_closed, created_at, gone_at, number)
    select a.id, a.course_id, a.title, a.description, a.category_id, a.module_id, a.date_assigned, a.due_date, a.is_draft,
           a.display_order, a.copy_group, -- as it is: work never dragged shares 0, and each page puts that in an order of its own
           case a.score_mode when 'proficiency' then 'levels' when 'dibels' then 'reading' else a.score_mode end,
           a.max_points, coalesce(a.rubric_id, (select m.rubric_id from public.rubric_deleted_mark m
                                                 join public.rubric r on r.id = m.rubric_id and r.deleted_at is not null
                                                where m.assessment_id = a.id and m.was_on order by r.deleted_at desc limit 1)),
           array(select x.tag_id from public.assessment_tag x join public.tag t on t.id = x.tag_id
                  where x.assessment_id = a.id order by t.display_order, t.label, t.id),
           a.core_competency_ids, a.evidence_type, a.weight, a.students_see_factored,
           case a.collab_mode when 'pairs' then 'pair' when 'groups' then 'group' else 'alone' end,
           fv_move.teachers_groups(a),
           (a.collab_config->>'groupCount')::smallint, fv_move.ids(a.collab_config->'excludedStudents'),
           fv_move.ids(a.collab_config->'eachStudent'), a.self_groups, a.self_group_max, fv_move.takes(a),
           a.recording_minutes, a.recording_minutes_per, a.after_due, a.accept_until, a.group_work, a.students_see_markup,
           fv_move.quiz(q), (q.fixes_closed_at at time zone c.timezone)::date, a.created_at, a.deleted_at, fv_move.turn(p_class)
      from public.assessment a join public.course c on c.id = a.course_id left join public.quiz q on q.assessment_id = a.id
     where a.course_id = p_class
        on conflict do nothing;
$$;
