-- What is a teacher's own and in no class.
create or replace function fv_move.own(p_teacher uuid) returns void
language sql set search_path = '' as $$
    insert into fv.starter (id, class_id, words, type, context, tags, position, number)
    select id, teacher_id, body, default_sentiment, default_context_type, default_dims,
           row_number() over (order by display_order, created_at, id) - 1, fv_move.turn(p_teacher)
      from public.observation_template where teacher_id = p_teacher on conflict do nothing;
    insert into fv.sentence (id, class_id, words, slots, condition, uses, created_at, number)
    select id, teacher_id, text, array(select jsonb_array_elements_text(slots)), condition, uses, created_at, fv_move.turn(p_teacher)
      from public.comment_template where teacher_id = p_teacher on conflict do nothing;
    insert into fv.wording (id, class_id, key, level, words, number)
    select fv.slot_id(jsonb_build_array('wording', teacher_id, competency_key, level)), teacher_id, competency_key, level, text, fv_move.turn(p_teacher)
      from public.competency_descriptor where teacher_id = p_teacher on conflict do nothing;
$$;

create or replace function fv_move.chosen(p_teacher uuid, p_key text, p_put jsonb) returns void
language sql set search_path = '' as $$
    insert into fv.preference (id, class_id, key, put, number)
    values (fv_move.slot('preference', p_teacher::text, p_key), p_teacher, p_key, p_put, 1) on conflict do nothing;
$$;

-- Empty where there is none. Some of today's rows hold a JSON null there.
create or replace function fv_move.fields_in(p jsonb) returns jsonb
language sql immutable set search_path = '' as $$ select case when jsonb_typeof(p) = 'object' then p else '{}' end $$;

-- How the teacher likes each screen. Two are kept another way now: the printing options as they are, and the list as on or off.
create or replace function fv_move.choices(p_teacher uuid) returns void
language sql set search_path = '' as $$
    select fv_move.chosen(p_teacher, x.key, x.put) from (
        select v.key, case when v.key like 'grades-print-options-%' and pg_input_is_valid(v.value #>> '{}', 'jsonb') then (v.value #>> '{}')::jsonb
                           when v.key = 'gb-sidebar-vis' then to_jsonb(v.value #>> '{}' <> 'false') else v.value end as put
          from public.teacher_preference p cross join lateral jsonb_each(fv_move.fields_in(p.dashboard_prefs->'view')) v where p.teacher_id = p_teacher
        union all
        select 'closedModules/' || m.key, m.value
          from public.teacher_preference p cross join lateral jsonb_each(fv_move.fields_in(p.dashboard_prefs->'closedModules')) m where p.teacher_id = p_teacher
        union all
        select k.key, k.value from public.teacher_preference p cross join lateral jsonb_each(fv_move.fields_in(p.dashboard_prefs)) k
         where p.teacher_id = p_teacher and k.key not in ('view', 'closedModules')
        union all
        select 'open_class', to_jsonb(active_course_id) from public.teacher_preference where teacher_id = p_teacher and active_course_id is not null
        union all
        -- Sentences offered from an approved comment, what was answered to each, and whether that report's are done.
        select concat_ws('-', 'gb-bank-offer', b.enrollment_id, b.term_key),
               jsonb_build_object('name', b.student_name, 'items', b.items, 'answers', b.answers)
          from public.bank_offer b join public.enrollment e on e.id = b.enrollment_id join public.course c on c.id = e.course_id
         where c.teacher_id = p_teacher
        union all
        select concat_ws('-', 'gb-bank-suggest', b.course_id, b.term_key), jsonb_build_object('status', b.status, 'isDone', b.done)
          from public.bank_review b join public.course c on c.id = b.course_id where c.teacher_id = p_teacher) x
     where x.put is not null and x.put <> 'null'
$$;
