-- What is a teacher's own and in no class, back where today keeps it.
create or replace function fv_move.back_own(p_teacher uuid) returns void
language plpgsql set search_path = '' as $$
declare
    _was jsonb := (select fv_move.fields_in(dashboard_prefs) from public.teacher_preference where teacher_id = p_teacher);
begin
    delete from public.observation_template t using fv.starter n where n.id = t.id and n.class_id = p_teacher and n.gone_at is not null;
    delete from public.comment_template t using fv.sentence n where n.id = t.id and n.class_id = p_teacher and n.gone_at is not null;
    delete from public.competency_descriptor t using fv.wording n
     where n.class_id = p_teacher and (n.gone_at is not null or btrim(n.words) = '') and (t.teacher_id, t.competency_key, t.level) = (p_teacher, n.key, n.level);
    perform fv_move.put_back('public.observation_template', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select id, class_id as teacher_id, words as body, type as default_sentiment, context as default_context_type, tags as default_dims, position as display_order
          from fv.starter where class_id = p_teacher and gone_at is null) r));
    perform fv_move.put_back('public.comment_template', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select id, class_id as teacher_id, words as text, to_jsonb(slots) as slots, condition, uses, created_at from fv.sentence where class_id = p_teacher and gone_at is null) r));
    perform fv_move.put_back('public.competency_descriptor', 'teacher_id, competency_key, level', (select jsonb_agg(to_jsonb(r)) from (
        select class_id as teacher_id, key as competency_key, level, words as text from fv.wording where class_id = p_teacher and gone_at is null and btrim(words) <> '') r));

    -- Its place among the teacher's choices is where it was, or with how they like each screen.
    with n as (select key, case when gone_at is null then nullif(put, 'null') end as put from fv.preference where class_id = p_teacher),
    v as (select key, case when put is null then null when key like 'grades-print-options-%' then to_jsonb(put::text) when key = 'gb-sidebar-vis' then to_jsonb(put #>> '{}') else put end as put
            from n where key <> 'open_class' and key !~ '^(gb-bank-offer|gb-bank-suggest)-' and key not like 'closedModules/%' and not _was ? key),
    t as (select key, put from n where _was ? key and key not in ('view', 'closedModules')),
    m as (select substr(key, 15) as key, put from n where key like 'closedModules/%'),
    p as (select (_was - array(select key from t)) || coalesce((select jsonb_object_agg(key, put) from t where put is not null), '{}')
              || jsonb_build_object('view', (fv_move.fields_in(_was->'view') - array(select key from v)) || coalesce((select jsonb_object_agg(key, put) from v where put is not null), '{}'),
                                    'closedModules', (fv_move.fields_in(_was->'closedModules') - array(select key from m)) || coalesce((select jsonb_object_agg(key, put) from m where put is not null), '{}')) as prefs)
    update public.teacher_preference x set dashboard_prefs = p.prefs, active_course_id = coalesce(
               (select c.id from n join public.course c on c.id::text = n.put #>> '{}' where n.key = 'open_class'), x.active_course_id)
      from p where x.teacher_id = p_teacher;

    perform fv_move.put_back('public.bank_offer', 'enrollment_id, term_key', (select jsonb_agg(to_jsonb(r)) from (
        select e.id as enrollment_id, substr(n.key, 52) as term_key, n.put->'name' as student_name, coalesce(n.put->'items', '[]') as items, coalesce(nullif(n.put->'answers', 'null'), '{}') as answers,
               coalesce(o.items_changed_at, now()) as items_changed_at
          from fv.preference n join public.enrollment e on e.id::text = substr(n.key, 15, 36) left join public.bank_offer o on (o.enrollment_id, o.term_key) = (e.id, substr(n.key, 52))
         where n.class_id = p_teacher and n.gone_at is null and n.key like 'gb-bank-offer-%' and n.put is not null) r));
    perform fv_move.put_back('public.bank_review', 'course_id, term_key', (select jsonb_agg(to_jsonb(r)) from (
        select c.id as course_id, substr(n.key, 54) as term_key, n.put->'status' as status, coalesce((n.put->>'isDone')::boolean, false) as done, coalesce(o.changed_at, now()) as changed_at
          from fv.preference n join public.course c on c.id::text = substr(n.key, 17, 36) left join public.bank_review o on (o.course_id, o.term_key) = (c.id, substr(n.key, 54))
         where n.class_id = p_teacher and n.gone_at is null and n.key like 'gb-bank-suggest-%' and n.put is not null) r));
end;
$$;
