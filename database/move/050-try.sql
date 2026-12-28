-- A quiz's passages, questions and tries. A question taken out is only gone, with its answers.
create or replace function fv_move.quizzes(p_class uuid) returns void
language sql set search_path = '' as $$
    insert into fv.passage (id, class_id, assessment_id, title, words, number)
    select p.id, a.course_id, a.id, p.title, p.text, fv_move.turn(p_class)
      from public.quiz_passage p join public.assessment a on a.id = p.assessment_id where a.course_id = p_class
        on conflict do nothing;

    insert into fv.question (id, class_id, assessment_id, passage_id, competency_id, kind, prompt, points, is_multiple, choices,
                             body, answer, for_everyone, position, version, gone_at, number)
    select q.id, a.course_id, a.id, q.passage_id, q.tag_id, q.kind, q.prompt, q.points, q.multiple, q.choices, q.body,
           (select jsonb_object_agg(e.key, e.value) filter (where e.value <> 'null')
              from jsonb_each(jsonb_build_object('answer', k.answer, 'tolerance', k.tolerance, 'why', k.why,
                                                 'accepted', k.accepted, 'rules', k.rules)) e),
           q.for_everyone,
           row_number() over (partition by a.id order by q.position nulls last, q.created_at, q.id) - 1,
           q.version, q.archived_at, fv_move.turn(p_class)
      from public.quiz_question q join public.assessment a on a.id = q.assessment_id
      left join public.quiz_key k on k.question_id = q.id where a.course_id = p_class
        on conflict do nothing;

    insert into fv.try (id, class_id, student_id, assessment_id, place, asked, answers, fixes, started_at, sent_at, is_reopened,
                        shown, answered, changed, number)
    select t.id, a.course_id, t.enrollment_id, a.id, t.try, t.question_order,
           (select coalesce(jsonb_object_agg(n.question_id, n.answer), '{}') from public.quiz_answer n where n.attempt_id = t.id),
           (select coalesce(jsonb_object_agg(f.question_id, jsonb_build_object('answer', f.answer, 'why', f.why, 'at', f.sent_at)), '{}')
              from public.quiz_fix f where f.attempt_id = t.id),
           t.started_at, t.sent_at, t.reopened_at is not null, coalesce(t.versions_shown, '{}'),
           (select coalesce(jsonb_object_agg(n.question_id, n.version), '{}') from public.quiz_answer n
             where n.attempt_id = t.id and n.version is not null),
           fv_move.ids(t.changed_at_send), fv_move.turn(p_class)
      from public.quiz_attempt t join public.assessment a on a.id = t.assessment_id where a.course_id = p_class
        on conflict do nothing;
$$;
