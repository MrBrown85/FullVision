-- Today keeps these days as numbers, counted from 1970.
create or replace function fv_move.day_dates(p jsonb) returns jsonb
language sql immutable set search_path = '' as $$
    select jsonb_build_object('due', coalesce((date '1970-01-01' + (p->>'d')::integer)::text, ''), 'late', coalesce(p->>'late', 'keep'),
                              'until', coalesce((date '1970-01-01' + (p->>'until')::integer)::text, ''))
$$;

-- What was written about each student, and to the class. Observations of several students become one for each: the first in the
-- class's order keeps its id.
create or replace function fv_move.observed(p_class uuid) returns table (observation uuid, student uuid, id uuid)
language sql stable set search_path = '' as $$
    select o.id, s.enrollment_id,
           case when row_number() over (partition by o.id order by n.position, n.id) = 1 then o.id
                else fv_move.slot('observation', o.id::text, s.enrollment_id::text) end
      from public.observation o join public.observation_student s on s.observation_id = o.id join fv.student n on n.id = s.enrollment_id
     where o.course_id = p_class and o.follow_up_of is null
$$;

create or replace function fv_move.notes(p_class uuid) returns void
language sql set search_path = '' as $$
    insert into fv.observation (id, class_id, student_id, words, type, context, tags, day, assessment_id, competency_id, starter,
                                created_at, number)
    select x.id, p_class, x.student, o.body, o.sentiment, o.context_type,
           o.dims || array(select 'tag:' || t.label from public.observation_custom_tag c join public.custom_tag t on t.id = c.custom_tag_id
                            where c.observation_id = o.id order by t.created_at, t.id),
           (o.created_at at time zone c.timezone)::date, o.assessment_id,
           (select t.id from public.observation_tag g join public.tag t on t.id = g.tag_id
             where g.observation_id = o.id order by t.display_order, t.label, t.id limit 1),
           o.template_id, o.created_at, fv_move.turn(p_class)
      from fv_move.observed(p_class) x join public.observation o on o.id = x.observation join public.course c on c.id = o.course_id
        on conflict do nothing;
    insert into fv.followup (id, class_id, observation_id, kind, words, created_at, number)
    select case when x.id = x.observation then f.id else fv_move.slot('followup', f.id::text, x.student::text) end, p_class, x.id,
           f.follow_up_kind, f.body, f.created_at, fv_move.turn(p_class)
      from fv_move.observed(p_class) x join public.observation f on f.follow_up_of = x.observation
        on conflict do nothing;

    -- Goals and the rest, a heading at a time today, are on its first competency.
    insert into fv.progress (id, class_id, student_id, competency_id, goal, said, level, number)
    select fv_move.slot('progress', x.student::text, x.competency::text), p_class, x.student, x.competency, x.goal, x.said, x.level, fv_move.turn(p_class)
      from (select e.id as student, fv_move.competency_of(s.id) as competency,
                   (select jsonb_build_object('words', g.body, 'at', g.updated_at) from public.goal g
                     where g.enrollment_id = e.id and g.section_id = s.id and btrim(g.body) <> '') as goal,
                   (select jsonb_build_object('words', coalesce(r.body, ''), 'confidence', r.confidence, 'at', r.updated_at)
                      from public.reflection r where r.enrollment_id = e.id and r.section_id = s.id) as said,
                   (select jsonb_build_object('level', o.level, 'reason', coalesce(nullif(btrim(o.reason), ''), '—'), 'at', o.updated_at)
                      from public.section_override o where o.enrollment_id = e.id and o.section_id = s.id) as level
              from public.enrollment e join public.section s on s.course_id = e.course_id where e.course_id = p_class) x
     where x.competency is not null and num_nonnulls(x.goal, x.said, x.level) > 0
        on conflict do nothing;

    insert into fv.selfassessment (id, class_id, student_id, term, com, col, ct, crt, ppi, par, sar, number)
    select fv.slot_id(jsonb_build_array('self', x.student, x.term)), p_class, x.student, x.term, x.puts->'COM', x.puts->'COL', x.puts->'CT',
           x.puts->'CRT', x.puts->'PPI', x.puts->'PAR', x.puts->'SAR', fv_move.turn(p_class)
      from (select e.id as student, coalesce(nullif(regexp_replace(a.term_key, '\D', '', 'g'), ''), '0')::smallint as term,
                   jsonb_object_agg(a.core_id, jsonb_build_object('step', a.level, 'words', coalesce(a.body, ''), 'goal', coalesce(a.goal, ''),
                                                                  'at', a.updated_at)) as puts
              from public.core_self_assessment a join public.enrollment e on e.id = a.enrollment_id
             where e.course_id = p_class group by 1, 2) x
        on conflict do nothing;

    insert into fv.noschool (id, class_id, day, moves, number)
    select fv_move.slot('noschool', p_class::text, d.day::text), p_class, d.day,
           (select coalesce(jsonb_agg(jsonb_build_object('work', m->'aid', 'from', fv_move.day_dates(m->'from'), 'to', fv_move.day_dates(m->'to'))
                                      order by i), '[]')
              from jsonb_array_elements(d.moves) with ordinality x (m, i) where m ? 'aid'), fv_move.turn(p_class)
      from public.no_school_day d where d.course_id = p_class and d.is_off
        on conflict do nothing;
$$;

create or replace function fv_move.forms(p_class uuid) returns void
language sql set search_path = '' as $$
    insert into fv.form (id, class_id, kind, title, about, report, template, parent_id, opens, closes, is_on, family_words, created_at, number)
    select id, course_id, kind, title, theme, report_period, template_id, parent_id, opens_on, closes_on, is_on, myed_comment, created_at, fv_move.turn(p_class)
      from public.questionnaire where course_id = p_class order by parent_id nulls first
        on conflict do nothing;
    insert into fv.ask (id, class_id, form_id, words, kind, options, cores, repeated, is_private, translations, position, gone_at, number)
    select q.id, f.course_id, f.id, q.prompt, q.kind, q.options, q.core_ids, q.repeated_key, q.teacher_only, q.prompt_translations,
           row_number() over (partition by f.id order by q.display_order, q.created_at, q.id) - 1, case when q.archived then q.updated_at end, fv_move.turn(p_class)
      from public.question q join public.questionnaire f on f.id = q.questionnaire_id where f.course_id = p_class
        on conflict do nothing;
    insert into fv.reply (id, class_id, form_id, student_id, answers, sent_at, number)
    select r.id, f.course_id, f.id, r.enrollment_id,
           (select coalesce(jsonb_object_agg(a.question_id, jsonb_strip_nulls(jsonb_build_object('num', a.value_num, 'text', a.value_text))
                                                            || case when a.value_json is null then '{}' else jsonb_build_object('json', a.value_json) end), '{}')
              from public.answer a where a.response_id = r.id), r.submitted_at, fv_move.turn(p_class)
      from public.response r join public.questionnaire f on f.id = r.questionnaire_id where f.course_id = p_class
        on conflict do nothing;

    insert into fv.feedback (id, class_id, student_id, assessment_id, makes_sense, question, plan, plan_at, went_well, sent_at, answer,
                             answer_seen_at, makes_sense_now, followup, followup_at, followup_answer, followup_seen_at, number)
    select id, course_id, enrollment_id, assessment_id, makes_sense = 'yes', question, plan, plan_at, went_well, sent_at,
           case when btrim(answer) <> '' then jsonb_build_object('words', answer, 'at', answered_at) end, answer_seen_at, sense_now = 'yes',
           follow_up, case when follow_up is not null then sense_now_at end,
           case when btrim(follow_up_answer) <> '' then jsonb_build_object('words', follow_up_answer, 'at', follow_up_answered_at) end,
           follow_up_answer_seen_at, fv_move.turn(p_class)
      from public.feedback_reflection where course_id = p_class
        on conflict do nothing;
$$;

create or replace function fv_move.bulletins(p_class uuid) returns void
language sql set search_path = '' as $$
    insert into fv.bulletin (id, class_id, kind, words, link, link_title, files, is_pinned, pinned_until, assessment_id, reactions_on,
                             edited_at, posted_at, number)
    select b.id, b.course_id, b.kind, b.body, b.link_url, b.link_title,
           (select coalesce(jsonb_agg(jsonb_build_object('name', f.title, 'kind', f.kind, 'pages',
                       (select jsonb_agg(fv_move.slot('page', f.id::text, n::text) order by n) from generate_series(1, f.page_count) n))
                       order by f.position, f.created_at, f.id), '[]')
              from public.bulletin_file f where f.bulletin_id = b.id and f.status = 'ready'),
           b.pinned, b.pinned_until, b.assessment_id, b.reactions_on, b.edited_at, b.posted_at, fv_move.turn(p_class)
      from public.bulletin b where b.course_id = p_class and b.posted_at is not null
       -- One with a file still to be copied would show without it.
       and b.id <> all (array(select w.id from fv_move.waits(p_class) w where w.thing = 'bulletin'))
        on conflict do nothing;
    insert into fv.reminder (id, class_id, bulletin_id, student_id, created_at, number)
    -- One made on the new side is known by when it was made.
    select coalesce((select m.id from fv.reminder m where m.bulletin_id = b.id and m.student_id is not distinct from x.student and m.created_at = x.at limit 1),
                    fv_move.slot('reminder', b.id::text, x.student::text)), p_class, b.id, x.student, x.at, fv_move.turn(p_class)
      from fv.bulletin b cross join lateral (
           select enrollment_id as student, reminded_at as at from public.bulletin_reminder where bulletin_id = b.id
           union all select null, shown_again_at from public.bulletin where id = b.id and shown_again_at is not null) x
     where b.class_id = p_class
        on conflict do nothing;
    insert into fv.bulletin_reader (class_id, bulletin_id, student_id, seen_at, reaction)
    select p_class, b.id, coalesce(s.enrollment_id, r.enrollment_id), coalesce(s.seen_at, r.updated_at), r.word
      from fv.bulletin b join (public.bulletin_seen s full join public.bulletin_reaction r using (bulletin_id, enrollment_id))
        on coalesce(s.bulletin_id, r.bulletin_id) = b.id where b.class_id = p_class
        on conflict do nothing;
$$;
