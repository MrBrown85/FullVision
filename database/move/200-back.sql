-- The way back: one class, whole, from the new tables to today's, so today's app can be opened again with the newest marks in
-- it. It is the move's mirror, piece by piece, and is run for a month after the switch (290-keep.sql). A row that already says
-- the same is left as it is, and one is taken away only where the new side says it was deleted.
-- Today's triggers are held off while it writes (fv_move.back): they would redraft a grade, or ask for a photo to be removed.
create or replace function fv_move.put_back(p_table text, p_key text, p_rows jsonb) returns bigint
language plpgsql set search_path = '' as $$
declare
    _keys  text[] := string_to_array(p_key, ', ');
    _all   text;
    _from  text;
    _set   text;
    _was   text;
    _is    text;
    _count bigint := 0;
begin
    if coalesce(jsonb_array_length(p_rows), 0) = 0 then return 0; end if;
    select string_agg(format('%I', k), ', '), string_agg(format('%1$I = excluded.%1$I', k), ', ') filter (where k <> all (_keys)),
           string_agg(format('t.%I', k), ', ') filter (where k <> all (_keys)),
           string_agg(format('excluded.%I', k), ', ') filter (where k <> all (_keys)),
           -- What the new side leaves empty and today never does is as today would have begun it.
           string_agg(coalesce((select format('coalesce(s.%I, %s)', k, pg_get_expr(d.adbin, d.adrelid)) from pg_catalog.pg_attribute a
                                  join pg_catalog.pg_attrdef d on (d.adrelid, d.adnum) = (a.attrelid, a.attnum)
                                 where a.attrelid = p_table::regclass and a.attname = k and a.attnotnull), format('s.%I', k)), ', ')
      into _all, _set, _was, _is, _from from jsonb_object_keys(p_rows->0) k;
    execute format('insert into %1$s as t (%2$s) select %4$s from jsonb_populate_recordset(null::%1$s, $1) s on conflict (%3$s) do ',
                   p_table, _all, p_key, _from)
            || case when _set is null then 'nothing' else format('update set %s where (%s) is distinct from (%s)', _set, _was, _is) end
      using p_rows;
    get diagnostics _count = row_count;
    return _count;
end;
$$;

-- Blank on both sides is no change: today keeps some as '' and some as nothing.
create or replace function fv_move.or_was(p_new text, p_was text) returns text
language sql immutable set search_path = '' as $$
    select case when coalesce(btrim(p_new), '') = '' and coalesce(btrim(p_was), '') = '' then p_was else p_new end
$$;

-- Deleted 30 days ago: due to go for good, on both sides the same night (fv.clear_out, and today's fv_retention_cleanup half an
-- hour before it). So it isn't copied back in between.
create or replace function fv_move.is_over(p_gone timestamptz) returns boolean
language sql stable set search_path = '' as $$ select coalesce(p_gone < now() - interval '30 days', false) $$;

create or replace function fv_move.owner(p_class uuid) returns uuid
language sql stable set search_path = '' as $$ select teacher_id from fv.class_adult where class_id = p_class and role = 'owner' limit 1 $$;

-- The heading a competency goes under today: the one it has, or a new one with its own id.
create or replace function fv_move.section_of(p_competency uuid) returns uuid
language sql stable set search_path = '' as $$ select coalesce((select section_id from public.tag where id = p_competency), p_competency) $$;

-- Files today's app would look for and storage doesn't have there yet (scripts/copy-class-files.mjs --back).
create table if not exists fv_move.to_send (
    bucket   text not null,
    path     text not null,
    name     text not null,   -- in the bucket "work"
    class_id uuid not null,
    primary key (bucket, path)
);

create or replace function fv_move.back_class(p_class uuid) returns void
language plpgsql set search_path = '' as $$
declare
    _table text;
begin
    update public.teacher t set display_name = n.name from fv.teacher n
     where n.id = t.id and t.id = fv_move.owner(p_class) and coalesce(t.display_name, '') <> n.name;

    perform fv_move.put_back('public.course', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select k.id, fv_move.owner(k.id) as teacher_id, k.name, k.grade_level, k.block, k.description, k.late_work as late_work_policy,
               k.colour as color, k.time_zone as timezone, k.is_archived, k.courses as curriculum_tags,
               case when k.terms is null then nullif(c.reporting_terms, fv_move.back_terms(fv_move.terms(c.reporting_terms)))
                    else fv_move.back_terms(k.terms) end as reporting_terms,
               k.grading_style as grading_system, k.method as calc_method, k.decay as decay_weight, k.recent_limit as recent_score_limit,
               k.level_order, k.folders_as_one as folders_count_as_one, k.courses_equal as courses_count_equally, k.scale as grading_scale,
               k.type_weights as category_weights, k.round_percent, k.student_page as student_page_enabled, k.returns as return_grades,
               k.cards_work_until, k.send_work, k.keep_photos as keep_photos_until, k.reflect as reflect_on_feedback,
               k.show_overall as show_my_learning, k.created_at, k.gone_at as deleted_at
          from fv.class k left join public.course c on c.id = k.id where k.id = p_class) r));
    perform fv_move.put_back('public.report_config', 'course_id', (select jsonb_agg(jsonb_build_object('course_id', id, 'blocks_config', report_setup))
                                                                     from fv.class where id = p_class and report_setup is not null));

    -- The class's own tags, by their words, in order.
    delete from public.observation_custom_tag x using public.custom_tag t, fv.class k
     where t.id = x.custom_tag_id and t.course_id = k.id and k.id = p_class and t.label <> all (k.tags);
    delete from public.custom_tag t using fv.class k where t.course_id = k.id and k.id = p_class and t.label <> all (k.tags);
    insert into public.custom_tag (id, course_id, label, created_at)
    select fv_move.slot('customtag', k.id::text, x.label), k.id, x.label, now() + x.at * interval '1 millisecond'
      from fv.class k cross join lateral unnest(k.tags) with ordinality x (label, at)
     where k.id = p_class and not exists (select 1 from public.custom_tag t where t.course_id = k.id and t.label = x.label);

    perform fv_move.put_back('public.category', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select id, class_id as course_id, name, weight, counting as calc_mode, position as display_order
          from fv.category where class_id = p_class and gone_at is null) r));
    foreach _table in array array['unit module', 'course subject', 'folder competency_group'] loop
        execute format('select fv_move.put_back(%L, ''id'', (select jsonb_agg(to_jsonb(r)) from (
            select id, class_id as course_id, name, colour as color, position as display_order %s from fv.%I where class_id = $1 and gone_at is null) r))',
            'public.' || split_part(_table, ' ', 2), case when _table like 'folder%' then ', is_one as counts_as_one' end, split_part(_table, ' ', 1)) using p_class;
    end loop;
end;
$$;

create or replace function fv_move.back_terms(p jsonb) returns jsonb
language sql immutable set search_path = '' as $$
    select jsonb_agg(jsonb_build_object('ordinal', t->'number', 'label', t->'name', 'starts_on', t->'starts', 'ends_on', t->'ends') order by i)
      from jsonb_array_elements(p) with ordinality x (t, i)
$$;

-- What was deleted on the new side and today has no place for once deleted. With triggers held off nothing goes with it by
-- itself, so fv_move.settle takes what hung on it, as today's own rules say.
create or replace function fv_move.back_gone(p_class uuid) returns void
language plpgsql set search_path = '' as $$
declare
    _t text[];
begin
    foreach _t slice 1 in array array[['category', 'category'], ['unit', 'module'], ['folder', 'competency_group'], ['course', 'subject'],
                                      ['checkbox', 'criterion_check'], ['criterion', 'criterion'], ['form', 'questionnaire'],
                                      ['bulletin', 'bulletin'], ['passage', 'quiz_passage'], ['observation', 'observation'],
                                      ['followup', 'observation'], ['handin', 'submission'], ['try', 'quiz_attempt'], ['reply', 'response']] loop
        execute format('delete from public.%I t using fv.%I n where n.id = t.id and n.class_id = $1 and n.gone_at is not null', _t[2], _t[1]) using p_class;
    end loop;
end;
$$;

-- Every row still names only rows that are there, by today's own rules: one whose owner went goes too, or lets go of it. Anything
-- else stops the way back, so today's tables are never left broken.
create or replace function fv_move.settle() returns void
language plpgsql set search_path = '' as $$
declare
    _f     record;
    _count bigint;
    _moved boolean := true;
begin
    while _moved loop
        _moved := false;
        for _f in
            select c.conrelid::regclass as child, c.confrelid::regclass as parent, c.confdeltype as rule, c.conname, x.*
              from pg_catalog.pg_constraint c cross join lateral (
                   select string_agg(format('c.%I = p.%I', a.attname, b.attname), ' and ') as same, string_agg(format('c.%I is not null', a.attname), ' and ') as named,
                          coalesce((select string_agg(format('%I = null', s.attname), ', ') from pg_catalog.pg_attribute s
                                     where s.attrelid = c.conrelid and s.attnum = any (c.confdelsetcols)), string_agg(format('%I = null', a.attname), ', ')) as let_go
                     from unnest(c.conkey, c.confkey) k (mine, its) join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.mine
                     join pg_catalog.pg_attribute b on b.attrelid = c.confrelid and b.attnum = k.its) x
             where c.contype = 'f' and c.connamespace in ('public'::regnamespace, 'student_submit'::regnamespace)
               and c.confrelid in (select oid from pg_catalog.pg_class where relnamespace in ('public'::regnamespace, 'student_submit'::regnamespace)) loop
            execute format(case _f.rule when 'c' then 'delete from %1$s c where %2$s and not exists (select 1 from %3$s p where %4$s)'
                                        when 'n' then 'update %1$s c set %5$s where %2$s and not exists (select 1 from %3$s p where %4$s)'
                                        else 'select 1 from %1$s c where %2$s and not exists (select 1 from %3$s p where %4$s)' end,
                           _f.child, _f.named, _f.parent, _f.same, _f.let_go);
            get diagnostics _count = row_count;
            if _count > 0 and _f.rule not in ('c', 'n') then raise exception '% rows of % would name nothing (%)', _count, _f.child, _f.conname; end if;
            _moved := _moved or _count > 0;
        end loop;
    end loop;
end;
$$;

create or replace function fv_move.back_map(p_class uuid) returns void
language plpgsql set search_path = '' as $$
declare
    -- Every heading must be in a course today. One that is in none goes in the class's first, or in one made for it.
    _course uuid := coalesce((select id from fv.course where class_id = p_class and gone_at is null order by position, id limit 1),
                             (select id from public.subject where course_id = p_class order by display_order, id limit 1),
                             fv_move.slot('subject', p_class::text));
begin
    if exists (select 1 from fv.competency where class_id = p_class) and not exists (select 1 from public.subject where id = _course) then
        insert into public.subject (id, course_id, name) values (_course, p_class, 'Learning Outcomes');
    end if;
    perform fv_move.put_back('public.section', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select distinct on (s.id) s.id, c.class_id as course_id, coalesce(nullif(btrim(c.heading), ''), c.name) as name, c.colour as color,
               coalesce((select o.id from fv.course o where o.id = c.course_id and o.gone_at is null), _course) as subject_id,
               (select f.id from fv.folder f where f.id = c.folder_id and f.gone_at is null) as competency_group_id,
               min(c.position) over (partition by s.id) as display_order,
               case when bool_and(c.gone_at is not null) over (partition by s.id) then c.gone_at end as removed_at
          from fv.competency c cross join lateral (select fv_move.section_of(c.id) as id) s
         where c.class_id = p_class order by s.id, c.gone_at nulls first, c.position) r));
    perform fv_move.put_back('public.tag', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select c.id, fv_move.section_of(c.id) as section_id, c.name as label, c.code, fv_move.or_was(c.words, t.i_can_text) as i_can_text,
               fv_move.or_was(c.source, t.source_text) as source_text, c.i_can as i_can_statements, c.bank_id, c.position as display_order
          from fv.competency c left join public.tag t on t.id = c.id where c.class_id = p_class) r));

    perform fv_move.put_back('public.rubric', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select n.id, n.class_id as course_id, n.name, n.style,
               (select jsonb_agg(jsonb_build_object('k', l->'k', 'name', l->'name', 'level', l->'level', 'mod', l->'sign') order by i)
                  from jsonb_array_elements(n.levels) with ordinality x (l, i)) as scale,
               to_jsonb(n.comments) as overall_comments, n.copy_group, n.gone_at as deleted_at, coalesce(t.created_at, now() + n.position * interval '1 millisecond') as created_at
          from fv.rubric n left join public.rubric t on t.id = n.id where n.class_id = p_class and not fv_move.is_over(n.gone_at)) r));
    delete from public.rubric_tag x using fv.rubric n where n.id = x.rubric_id and n.class_id = p_class and x.tag_id <> all (n.competencies);
    insert into public.rubric_tag (rubric_id, tag_id)
    select n.id, c from fv.rubric n cross join lateral unnest(n.competencies) c where n.class_id = p_class on conflict do nothing;

    perform fv_move.put_back('public.criterion', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select n.id, n.rubric_id, n.name, n.weight, n.comments, n.is_each as grade_individually, n.position as display_order,
               fv_move.or_was(n.words->>'1', t.level_1_descriptor) as level_1_descriptor, fv_move.or_was(n.words->>'2', t.level_2_descriptor) as level_2_descriptor,
               fv_move.or_was(n.words->>'3', t.level_3_descriptor) as level_3_descriptor, fv_move.or_was(n.words->>'4', t.level_4_descriptor) as level_4_descriptor,
               fv_move.or_was(n.words->>'5', t.level_5_descriptor) as level_5_descriptor, fv_move.or_was(n.words->>'6', t.level_6_descriptor) as level_6_descriptor,
               coalesce((n.points->>'1')::numeric, 1) as level_1_value, coalesce((n.points->>'2')::numeric, 2) as level_2_value,
               coalesce((n.points->>'3')::numeric, 3) as level_3_value, coalesce((n.points->>'4')::numeric, 4) as level_4_value
          from fv.criterion n left join public.criterion t on t.id = n.id where n.class_id = p_class and n.gone_at is null) r));
    delete from public.criterion_tag x using fv.criterion n where n.id = x.criterion_id and n.class_id = p_class
                                                                and (n.gone_at is not null or x.tag_id <> all (n.competencies));
    insert into public.criterion_tag (criterion_id, tag_id)
    select n.id, c from fv.criterion n cross join lateral unnest(n.competencies) c where n.class_id = p_class and n.gone_at is null on conflict do nothing;
    perform fv_move.put_back('public.criterion_check', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select k.id, k.criterion_id, k.level, k.label, k.position as display_order from fv.checkbox k join fv.criterion n on n.id = k.criterion_id
         where k.class_id = p_class and k.gone_at is null and n.gone_at is null) r));
    delete from public.criterion_check k using fv.criterion n where n.id = k.criterion_id and n.class_id = p_class and n.gone_at is not null;
end;
$$;

create or replace function fv_move.back_students(p_class uuid) returns void
language plpgsql set search_path = '' as $$
begin
    perform fv_move.put_back('public.student', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select p.id, p.teacher_id, p.first_name, fv_move.or_was(p.last_name, t.last_name) as last_name,
               fv_move.or_was(p.preferred_name, t.preferred_name) as preferred_name, fv_move.or_was(p.pronouns, t.pronouns) as pronouns,
               fv_move.or_was(p.school_number, t.student_number) as student_number, p.born as date_of_birth, p.created_at
          from fv.person p left join public.student t on t.id = p.id
         where exists (select 1 from fv.student s where s.person_id = p.id and s.class_id = p_class)) r));
    perform fv_move.put_back('public.enrollment', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select s.id, s.person_id as student_id, s.class_id as course_id, s.designations, s.position as roster_position, s.is_flagged,
               s.show_overall as show_overall_grade, s.created_at as enrolled_at, s.gone_at as withdrawn_at,
               case when s.page_paused then coalesce(e.page_paused_at, now()) end as page_paused_at
          from fv.student s left join public.enrollment e on e.id = s.id where s.class_id = p_class) r));

    -- Today keeps notes apart. Changed on the new side, they are one.
    with is_new as (
        select s.id, s.note from fv.student s where s.class_id = p_class and coalesce(btrim(s.note), '') is distinct from coalesce(btrim(
            (select string_agg(n.body, E'\n\n' order by n.created_at, n.id) from public.note n where n.enrollment_id = s.id)), '')),
    gone as (delete from public.note n using is_new i where n.enrollment_id = i.id)
    insert into public.note (id, enrollment_id, body) select gen_random_uuid(), id, note from is_new where btrim(note) <> '';

    perform fv_move.put_back('public.scan_label', 'id', (select jsonb_agg(to_jsonb(r) order by r.retired_at is null) from (
        select l.id, l.student_id as enrollment_id, l.code, case when l.is_retired or l.gone_at is not null then coalesce(t.retired_at, now()) end as retired_at
          from fv.sticker l left join public.scan_label t on t.id = l.id where l.class_id = p_class) r));
    perform fv_move.put_back('public.student_card', 'id', (select jsonb_agg(to_jsonb(r) order by r.stopped_at is null) from (
        select k.id, k.student_id as enrollment_id, k.seq, k.code_tag as code_hmac, k.password_tag as pw_hmac, k.key_id, k.works_until, k.made_at as created_at,
               k.printed_at, k.opened_at as last_opened_at, k.stopped_at, k.locked_at, k.wrong_tries, k.wrong_times from fv.card k where k.class_id = p_class) r));
    insert into student_submit.device_session (id, token_hash, created_at)
    select distinct d.id, d.token_hash, d.started_at from fv.student_session d join fv.student_session_place p on p.session_id = d.id
      join fv.student s on s.id = p.student_id where s.class_id = p_class on conflict do nothing;
    insert into student_submit.device_session_enrollment (session_id, enrollment_id, card_id, added_at)
    select p.session_id, p.student_id, p.card_id, p.added_at from fv.student_session_place p join fv.student s on s.id = p.student_id
     where s.class_id = p_class on conflict do nothing;
end;
$$;
