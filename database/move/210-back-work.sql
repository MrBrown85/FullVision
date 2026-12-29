-- Students' own groups of two or more that stand, which today lists with the teacher's.
create or replace function fv_move.in_team(p_members jsonb) returns jsonb
language sql immutable set search_path = '' as $$
    select jsonb_agg(m->'student' order by m->>'joined') from jsonb_array_elements(p_members) m where m->>'left' is null
$$;
create or replace function fv_move.is_standing(t fv.team) returns boolean
language sql immutable set search_path = '' as $$
    select t.gone_at is null and coalesce(t.answer->>'said' = 'ok', true) and coalesce(jsonb_array_length(fv_move.in_team(t.members)), 0) > 1
$$;
create or replace function fv_move.standing_teams(p_work uuid) returns jsonb
language sql stable set search_path = '' as $$
    select coalesce(jsonb_agg(fv_move.in_team(t.members) order by t.created_at, t.id), '[]') from fv.team t where t.assessment_id = p_work and fv_move.is_standing(t)
$$;

-- Work, as today keeps it. What it was filed under and is now deleted, it is under no more.
create or replace function fv_move.back_groups(a fv.assessment, p_was jsonb) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_strip_nulls(coalesce(p_was, '{}') - array['pairs', 'groups', 'groupCount', 'excludedStudents', 'eachStudent', 'gradedSeparately', 'apart']
        || jsonb_build_object(case a.way when 'pair' then 'pairs' else 'groups' end, coalesce(a.groups, '[]') || fv_move.standing_teams(a.id), 'groupCount', a.group_count,
               'excludedStudents', nullif(to_jsonb(a.left_out), '[]'), 'eachStudent', nullif(to_jsonb(a.each_student), '[]'),
               'gradedSeparately', (select jsonb_agg(m.student_id order by m.student_id) from fv.mark_part m where m.assessment_id = a.id and m.part = 'separate'
                                       and m.is_on and num_nonnulls(m.criterion_id, m.competency_id) = 0),
               'apart', (select jsonb_object_agg(x.student_id, x.those) from (
                            select m.student_id, jsonb_agg(coalesce(m.criterion_id, m.competency_id) order by coalesce(m.criterion_id, m.competency_id)) as those
                              from fv.mark_part m where m.assessment_id = a.id and m.part = 'separate' and m.is_on
                               and num_nonnulls(m.criterion_id, m.competency_id) = 1 group by 1) x)))
$$;

create or replace function fv_move.back_work(p_class uuid) returns void
language plpgsql set search_path = '' as $$
begin
    perform fv_move.put_back('public.assessment', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select a.id, a.class_id as course_id, a.title, fv_move.or_was(a.description, t.description) as description,
               (select c.id from fv.category c where c.id = a.category_id and c.gone_at is null) as category_id,
               (select u.id from fv.unit u where u.id = a.unit_id and u.gone_at is null) as module_id,
               a.assigned as date_assigned, a.due as due_date, a.is_draft, a.position as display_order, a.copy_group,
               case a.scoring when 'levels' then 'proficiency' when 'reading' then 'dibels' else a.scoring end as score_mode, a.max_points,
               (select b.id from fv.rubric b where b.id = a.rubric_id and b.gone_at is null) as rubric_id,
               a.core as core_competency_ids, a.kind as evidence_type, a.factor as weight, a.shows_factored as students_see_factored,
               case a.way when 'pair' then 'pairs' when 'group' then 'groups' else 'none' end as collab_mode,
               case when a.way = 'alone' then t.collab_config else fv_move.back_groups(a, t.collab_config) end as collab_config,
               a.self_groups, a.self_group_max, x.nothing as students_send, x.photos as takes_photos, x.writing as takes_writing,
               x.recording as takes_recording, x.link as takes_link, a.recording_minutes, a.recording_per as recording_minutes_per, a.after_due,
               a.accept_until, a.group_work, a.shows_markup as students_see_markup, a.created_at, a.gone_at as deleted_at
          from fv.assessment a left join public.assessment t on t.id = a.id
         cross join lateral (select case when a.takes = '{}' then 'nothing' when 'files' = any (a.takes) then 'photos_files' else 'photos' end as nothing,
                    case when a.takes = '{}' then coalesce(t.takes_photos, true) else 'photos' = any (a.takes) end as photos,
                    case when a.takes = '{}' then coalesce(t.takes_writing, false) else 'writing' = any (a.takes) end as writing,
                    case when a.takes = '{}' then coalesce(t.takes_recording, false) else 'recording' = any (a.takes) end as recording,
                    case when a.takes = '{}' then coalesce(t.takes_link, false) else 'link' = any (a.takes) end as link) x
         where a.class_id = p_class and not fv_move.is_over(a.gone_at)) r));
    delete from public.assessment_tag x using fv.assessment a where a.id = x.assessment_id and a.class_id = p_class and x.tag_id <> all (a.competencies);
    insert into public.assessment_tag (assessment_id, tag_id)
    select a.id, c from fv.assessment a cross join lateral unnest(a.competencies) c where a.class_id = p_class on conflict do nothing;

    delete from public.quiz q using fv.assessment a where a.id = q.assessment_id and a.class_id = p_class and a.quiz is null;
    perform fv_move.put_back('public.quiz', 'assessment_id', (select jsonb_agg(to_jsonb(r)) from (
        select a.id as assessment_id, a.quiz->'shufflesQuestions' as shuffle_questions, a.quiz->'shufflesChoices' as shuffle_choices, a.quiz->'tries' as tries,
               a.quiz->'counts' as counts, a.quiz->'shows' as shows, a.quiz->'showsTotal' as add_total, a.quiz->'afterDue' as after_due,
               a.quiz->'openUntil' as accept_until, case a.quiz->>'corrections' when 'nothing' then 'none' else a.quiz->>'corrections' end as corrections,
               case when (q.fixes_closed_at at time zone c.time_zone)::date is not distinct from a.fixes_closed then q.fixes_closed_at
                    else (a.fixes_closed + time '12:00') at time zone c.time_zone end as fixes_closed_at
          from fv.assessment a join fv.class c on c.id = a.class_id left join public.quiz q on q.assessment_id = a.id
         where a.class_id = p_class and a.quiz is not null) r));
end;
$$;

create or replace function fv_move.back_quizzes(p_class uuid) returns void
language plpgsql set search_path = '' as $$
declare
    _count bigint;
begin
    perform fv_move.put_back('public.quiz_passage', 'id', (select jsonb_agg(jsonb_build_object('id', id, 'assessment_id', assessment_id, 'title', title, 'text', words))
                                                             from fv.passage where class_id = p_class and gone_at is null));
    -- Two may not share a place even for a moment, so those that change theirs step aside first.
    update public.quiz_question q set position = null, archived_at = now() from (
        select id, case when gone_at is null then row_number() over (partition by assessment_id, gone_at is null order by position, id) end as at
          from fv.question where class_id = p_class) n where n.id = q.id and q.position is not null and q.position is distinct from n.at;
    perform fv_move.put_back('public.quiz_question', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select q.id, q.assessment_id, (select p.id from fv.passage p where p.id = q.passage_id and p.gone_at is null) as passage_id, q.competency_id as tag_id,
               q.kind, q.prompt, q.points, q.is_multiple as multiple, q.choices, q.body, q.for_everyone, q.version, q.gone_at as archived_at,
               case when q.gone_at is null then row_number() over (partition by q.assessment_id, q.gone_at is null order by q.position, q.id) end as position
          from fv.question q where q.class_id = p_class) r));
    delete from public.quiz_key k using fv.question q where q.id = k.question_id and q.class_id = p_class and q.answer is null;
    perform fv_move.put_back('public.quiz_key', 'question_id', (select jsonb_agg(to_jsonb(r)) from (
        select id as question_id, answer->'answer' as answer, answer->'tolerance' as tolerance, answer->'why' as why, answer->'accepted' as accepted,
               answer->'rules' as rules from fv.question where class_id = p_class and answer is not null) r));

    perform fv_move.put_back('public.quiz_attempt', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select t.id, t.assessment_id, t.student_id as enrollment_id, t.place as try, t.asked as question_order, t.started_at, t.sent_at,
               case when t.is_reopened then coalesce(o.reopened_at, now()) end as reopened_at, coalesce(t.shown, '{}') as versions_shown,
               to_jsonb(t.changed) as changed_at_send
          from fv.try t left join public.quiz_attempt o on o.id = t.id where t.class_id = p_class and t.gone_at is null) r));
    delete from public.quiz_answer n using fv.try t where t.id = n.attempt_id and t.class_id = p_class and not t.answers ? n.question_id::text;
    delete from public.quiz_fix n using fv.try t where t.id = n.attempt_id and t.class_id = p_class and not t.fixes ? n.question_id::text;
    perform fv_move.put_back('public.quiz_answer', 'attempt_id, question_id', (select jsonb_agg(to_jsonb(r)) from (
        select t.id as attempt_id, e.key as question_id, t.assessment_id, e.value as answer, coalesce(o.saved_at, t.sent_at, t.started_at, now()) as saved_at,
               t.answered->e.key as version, m.points as given_points, m.level as given_level,
               case when exists (select 1 from fv.mark_part k where k.part = 'remark' and k.try_id = t.id and k.question_id::text = e.key
                                    and k.put = jsonb_build_object('text', o.note, 'onlyMe', false)) then o.note end as note
          from fv.try t cross join lateral jsonb_each(t.answers) e
          left join public.quiz_answer o on o.attempt_id = t.id and o.question_id::text = e.key
          left join lateral (select fv.mark_put(k)->'points' as points, fv.mark_put(k)->'level' as level from fv.mark_part k
                              where k.part = 'assessed' and k.try_id = t.id and k.question_id::text = e.key) m on true
         where t.class_id = p_class and t.gone_at is null) r));
    perform fv_move.put_back('public.quiz_fix', 'attempt_id, question_id', (select jsonb_agg(to_jsonb(r)) from (
        select t.id as attempt_id, e.key as question_id, t.assessment_id, e.value->'answer' as answer, e.value->'why' as why, e.value->'at' as sent_at
          from fv.try t cross join lateral jsonb_each(t.fixes) e where t.class_id = p_class and t.gone_at is null) r));

    -- What the teacher changed or wrote on an answer. A remark still beside the answer stays there.
    with n as (
        select m.try_id, m.question_id, m.assessment_id, (jsonb_agg(m.put) filter (where m.part = 'review'))->0 as review,
               (jsonb_agg(m.put) filter (where m.part = 'remark'))->0 as remark, max(m.made_at) as made_at
          from fv.mark_part m where m.class_id = p_class and m.part in ('review', 'remark') group by 1, 2, 3),
    r as (
        select n.try_id as attempt_id, n.question_id, n.assessment_id, n.review->'reason' as reason, n.review->'points' as points,
               case when q.note is null then n.remark->'text' end as note, coalesce(q.note is null and (n.remark->>'onlyMe')::boolean, false) as note_only_me,
               n.made_at as updated_at
          from n left join public.quiz_answer q on q.attempt_id = n.try_id and q.question_id = n.question_id),
    gone as (delete from public.quiz_review v using r where v.attempt_id = r.attempt_id and v.question_id = r.question_id and num_nonnulls(r.reason, r.note) = 0)
    select fv_move.put_back('public.quiz_review', 'attempt_id, question_id', (select jsonb_agg(to_jsonb(r)) from r where num_nonnulls(r.reason, r.note) > 0)) into _count;

    delete from public.quiz_written_mark w using fv.mark_part m
     where m.class_id = p_class and m.part = 'wrote' and (m.student_id, m.assessment_id) = (w.enrollment_id, w.assessment_id)
       and not coalesce(m.put, '{}') ? case w.target when 'points' then 'score/' else 'level/' || w.target end;
    perform fv_move.put_back('public.quiz_written_mark', 'assessment_id, enrollment_id, target', (select jsonb_agg(to_jsonb(r)) from (
        select m.assessment_id, m.student_id as enrollment_id, case e.key when 'score/' then 'points' else substr(e.key, 7) end as target, m.made_at as changed_at,
               case when e.key = 'score/' then jsonb_build_object('score', e.value->'put'->'points', 'outOf', e.value->'put'->'outOf', 'mod', 0)
                         || case when e.value->'from' <> e.value->'put' then jsonb_build_object('sugg', e.value->'from'->'points', 'suggOutOf', e.value->'from'->'outOf') else '{}' end
                    else jsonb_build_object('score', e.value->'put'->'level', 'mod', e.value->'put'->'sign')
                         || case when e.value->'from' <> e.value->'put' then jsonb_build_object('sugg', e.value->'from'->'level') else '{}' end end as mark
          from fv.mark_part m cross join lateral jsonb_each(m.put) e where m.class_id = p_class and m.part = 'wrote' and m.put is not null) r));
    delete from public.quiz_write_later l using fv.mark_part m where m.class_id = p_class and m.part = 'writeOn' and fv.mark_put(m) is null
                                                                 and (m.student_id, m.assessment_id) = (l.enrollment_id, l.assessment_id);
    perform fv_move.put_back('public.quiz_write_later', 'assessment_id, enrollment_id', (select jsonb_agg(to_jsonb(r)) from (
        select assessment_id, student_id as enrollment_id, class_id as course_id, fv.mark_put(m) as write_on, made_at as updated_at
          from fv.mark_part m where class_id = p_class and part = 'writeOn' and fv.mark_put(m) is not null) r));
end;
$$;
