-- The move: one class, whole, from today's tables (public) to the new ones (fv), in one transaction. Today's are only read.
-- Every row keeps its own id and times, under one change made by its teacher. A class can be moved again until it is in use:
-- fv_move.take_out first, which touches only fv.
create schema if not exists fv_move;
revoke all on schema fv_move from public;

-- What was deleted for good on the new side since the move, by its id: today's side deletes it too (280-forget.sql).
create table if not exists fv_move.forgotten (
    thing    text        not null,
    id       uuid        not null,
    class_id uuid,       -- none: a person
    noted_at timestamptz not null default now(),
    done_at  timestamptz,   -- when today's side had it no more
    primary key (thing, id)
);

-- What today's side has under an id the new side no longer knows it by, for a class whose clock has stopped: a pen mark, a sound
-- or a document that was on both sides when they were last the same. Not on the new side now, it was deleted there, and is not
-- brought back (295-late-alone.sql).
create table if not exists fv_move.known (
    class_id uuid not null references fv.class (id) on delete cascade,
    thing    text not null,
    id       uuid not null,
    primary key (class_id, thing, id)
);

-- When both sides of a class were last made the same; before that, never (fv_move.watch, 290-keep.sql).
create or replace function fv_move.same_at(p_class uuid) returns timestamptz
language plpgsql stable set search_path = '' as $$
begin
    return coalesce((select w.kept_at from fv_move.watch w where w.class_id = p_class), '-infinity');
end;
$$;

-- The id of what there is one of for these, as a device works it out (layer/slot.ts).
create or replace function fv_move.slot(variadic p text[]) returns uuid
language sql stable set search_path = '' as $$ select fv.slot_id(to_jsonb(p)) $$;

-- A teacher, their own things' place, and every person they keep.
create or replace function fv_move.teacher(p_teacher uuid) returns void
language sql set search_path = '' as $$
    insert into fv.teacher (id, name, created_at)
    select id, coalesce(display_name, ''), created_at from public.teacher where id = p_teacher
        on conflict do nothing;
    insert into fv.class (id, name) values (p_teacher, 'Mine') on conflict do nothing;
    insert into fv.class_adult (class_id, teacher_id, role) values (p_teacher, p_teacher, 'owner') on conflict do nothing;
    insert into fv.class_log (class_id, number) values (p_teacher, 1) on conflict do nothing;
    insert into fv.person (id, teacher_id, first_name, last_name, preferred_name, pronouns, school_number, born, created_at)
    select id, teacher_id, first_name, last_name, preferred_name, pronouns, student_number, date_of_birth, created_at
      from public.student where teacher_id = p_teacher
        on conflict do nothing;
$$;

-- The number this run's rows carry: 1 as the class moves, and one more each time something late is brought over (130-late.sql).
create or replace function fv_move.turn(p_class uuid) returns bigint
language sql stable set search_path = '' as $$ select number from fv.class_log where class_id = p_class $$;

create or replace function fv_move.terms(p jsonb) returns jsonb
language sql immutable set search_path = '' as $$
    select jsonb_agg(jsonb_build_object('number', (t->>'ordinal')::integer, 'name', t->>'label',
                                        'starts', left(t->>'starts_on', 10), 'ends', left(t->>'ends_on', 10)) order by i)
      from jsonb_array_elements(p) with ordinality x (t, i)
$$;

create or replace function fv_move.class(p_class uuid) returns void
language sql set search_path = '' as $$
    insert into fv.class (id, name, grade_level, block, description, late_work, colour, time_zone, is_archived, courses,
                          tags, terms, grading_style, method, decay, recent_limit, level_order, folders_as_one,
                          courses_equal, scale, type_weights, round_percent, student_page, returns, cards_work_until,
                          send_work, keep_photos, reflect, show_overall, report_setup, created_at, opened_at, gone_at, number)
    select c.id, c.name, c.grade_level, c.block, c.description, c.late_work_policy, c.color, c.timezone, c.is_archived,
           coalesce(c.curriculum_tags, '{}'),
           array(select label from public.custom_tag t where t.course_id = c.id order by t.created_at, t.id),
           fv_move.terms(c.reporting_terms), c.grading_system, c.calc_method, c.decay_weight, c.recent_score_limit,
           c.level_order, c.folders_count_as_one, c.courses_count_equally, c.grading_scale, c.category_weights,
           c.round_percent, c.student_page_enabled, c.return_grades, c.cards_work_until, c.send_work, c.keep_photos_until,
           c.reflect_on_feedback, c.show_my_learning,
           (select r.blocks_config from public.report_config r where r.course_id = c.id), c.created_at,
           greatest(c.created_at, (select o.last_opened_at from public.course_opened o where o.course_id = c.id)), c.deleted_at, 1
      from public.course c where c.id = p_class;
    insert into fv.class_adult (class_id, teacher_id, role)
    select id, teacher_id, 'owner' from public.course where id = p_class;
    insert into fv.class_log (class_id, number) values (p_class, 1);
    insert into fv.change (id, class_id, number, device_id, made_by, made_at, outcome)
    select gen_random_uuid(), id, 1, gen_random_uuid(), teacher_id, now(), '{"moved": true}' from public.course where id = p_class;
$$;

create or replace function fv_move.change_of(p_class uuid) returns uuid
language sql stable set search_path = '' as $$
    select id from fv.change where class_id = p_class and number = fv_move.turn(p_class)
$$;

-- What the class's work is sorted by, and what proficiency is judged on. A heading and its first competency are one here;
-- any more it had are competencies of their own under its name.
create or replace function fv_move.map(p_class uuid) returns void
language sql set search_path = '' as $$
    insert into fv.category (id, class_id, name, weight, counting, position, number)
    select id, course_id, name, weight, calc_mode, display_order, fv_move.turn(p_class) from public.category where course_id = p_class
        on conflict do nothing;
    insert into fv.unit (id, class_id, name, colour, position, number)
    select id, course_id, name, color, display_order, fv_move.turn(p_class) from public.module where course_id = p_class
        on conflict do nothing;
    insert into fv.course (id, class_id, name, colour, position, number)
    select id, course_id, name, color, display_order, fv_move.turn(p_class) from public.subject where course_id = p_class
        on conflict do nothing;
    insert into fv.folder (id, class_id, name, colour, is_one, position, number)
    select id, course_id, name, color, counts_as_one, display_order, fv_move.turn(p_class) from public.competency_group where course_id = p_class
        on conflict do nothing;
    insert into fv.competency (id, class_id, name, code, words, source, i_can, heading, bank_id, colour, course_id, folder_id,
                               position, gone_at, number)
    select t.id, s.course_id, t.label, t.code, t.i_can_text, t.source_text, t.i_can_statements, s.name, t.bank_id, s.color,
           s.subject_id, s.competency_group_id,
           row_number() over (order by s.display_order, j.display_order, j.name, j.id, s.name, s.id, t.display_order, t.label, t.id) - 1,
           s.removed_at, fv_move.turn(p_class)
      from public.tag t join public.section s on s.id = t.section_id join public.subject j on j.id = s.subject_id
     where s.course_id = p_class
        on conflict do nothing;
$$;

-- The competency that stands for a heading: its first.
create or replace function fv_move.competency_of(p_section uuid) returns uuid
language sql stable set search_path = '' as $$
    select id from public.tag where section_id = p_section order by display_order, label, id limit 1
$$;

