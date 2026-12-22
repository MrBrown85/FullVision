-- One made-up teacher with four full classes, made through the app's own write functions so every row is one the
-- app could have written. scripts/local-db.mjs then copies this teacher (copy-teacher.sql). No real person is here.

create schema if not exists local_db;

create or replace function local_db.make_class(p_no int) returns uuid
language plpgsql
as $$
declare
    _first text[] := array['Ava','Liam','Noor','Mateo','Harpreet','Chloe','Ethan','Mei','Jasper','Simran','Owen','Zara',
                           'Lucas','Anika','Felix','Rowan','Priya','Caleb','Isla','Tomas','Leah','Arjun','Nina','Kai',
                           'Sofia','Dylan','Yuna','Marcus'];
    _last  text[] := array['Alder','Birch','Cedar','Dogwood','Elm','Fir','Garry','Hemlock','Ivy','Juniper','Kelp',
                           'Larch','Maple','Nettle','Oak','Pine','Quill','Reed','Spruce','Thistle','Umber','Vine',
                           'Willow','Yarrow','Aspen','Bracken','Clover','Fern'];
    _tags uuid[] := '{}'; _enr uuid[] := '{}'; _crit uuid[];
    c uuid; subj uuid; cat uuid; md uuid; cg uuid; sec uuid; rub uuid; a uuid; e uuid; i int; j int; k int; r jsonb;
begin
    c := public.create_course(p_name => 'Science 9 Block ' || p_no, p_grade_level => '9',
                              p_subjects => array['Science'], p_grading_system => 'both',
                              p_idempotency_key => gen_random_uuid());
    select id into subj from public.subject where course_id = c;
    cat := public.upsert_category(null, c, 'Class Work', 100, 0, gen_random_uuid());
    cg := public.upsert_competency_group(null, c, 'Curricular Competencies', '#336699', 0, gen_random_uuid());
    for i in 1..4 loop
        sec := public.upsert_section(null, subj, 'Competency ' || i, '#336699', cg, i, gen_random_uuid());
        for j in 1..3 loop
            _tags := _tags || public.upsert_tag(null, sec, 'Standard ' || i || '.' || j, 'S' || i || j,
                                                'I can do standard ' || i || '.' || j, j, gen_random_uuid());
        end loop;
    end loop;
    rub := public.upsert_rubric(null, c, 'Lab Rubric',
        (select jsonb_agg(jsonb_build_object('name', 'Criterion ' || n, 'level_3_descriptor', 'Meets the standard',
                'linked_tag_ids', jsonb_build_array(_tags[n * 3]))) from generate_series(1, 4) n),
        gen_random_uuid(), gen_random_uuid(), 'advanced', to_jsonb(_tags[1:1]));
    select array_agg(id) into _crit from public.criterion where rubric_id = rub;

    for i in 1..28 loop
        r := public.create_student_and_enroll(c, _first[i], _last[1 + (i + p_no * 5) % 28],
                p_student_number => lpad((p_no * 1000 + i)::text, 7, '0'), p_date_of_birth => date '2011-01-01' + i * 11,
                p_idempotency_key => gen_random_uuid());
        _enr := _enr || (r->>'enrollment_id')::uuid;
    end loop;

    for i in 1..30 loop
        if i % 10 = 1 then
            md := public.upsert_module(null, c, 'Unit ' || (i / 10 + 1), '#336699', i, gen_random_uuid());
        end if;
        a := public.create_assessment(c, 'Assessment ' || i, cat, p_module_id => md,
                p_date_assigned => date '2026-09-08' + i * 3, p_due_date => date '2026-09-10' + i * 3,
                p_score_mode => case when i % 3 = 0 then 'points' else 'proficiency' end,
                p_max_points => case when i % 3 = 0 then 20 end, p_rubric_id => case when i % 3 = 1 then rub end,
                p_tag_ids => array[_tags[1 + i % 12], _tags[1 + (i + 5) % 12]], p_idempotency_key => gen_random_uuid());
        foreach e in array _enr loop
            k := 1 + abs(hashtext(e::text || i)) % 100;
            if k <= 4 then
                perform public.set_score_status(e, a, case when k <= 2 then 'NS' else 'EXC' end);
            elsif i % 3 = 0 then
                perform public.upsert_score(e, a, 8 + k % 13, null);
            elsif i % 3 = 1 then
                for j in 1..array_length(_crit, 1) loop
                    perform public.upsert_rubric_score(e, a, _crit[j], 1 + (k + j) % 4, null, null, null);
                end loop;
            else
                perform public.upsert_tag_score(e, a, _tags[1 + i % 12], 1 + k % 4, null, null);
                perform public.upsert_tag_score(e, a, _tags[1 + (i + 5) % 12], 1 + (k / 4) % 4, null, null);
            end if;
            if k > 90 then
                perform public.save_score_comment(e, a, 'Clear work. Next time, explain how the evidence fits.');
            end if;
        end loop;
    end loop;

    foreach e in array _enr loop
        perform public.save_term_rating(e, 1, jsonb_build_object('work_habits_rating', 3, 'narrative_html',
            '<p>A steady term. Labs are careful and complete, and questions in class are thoughtful.</p>'));
        for i in 1..3 loop
            perform public.create_observation(c, 'Helped the group plan the lab.', 'strength', null, null, array[e],
                                              array[_tags[i]], '{}'::uuid[], gen_random_uuid());
        end loop;
    end loop;
    return c;
end;
$$;

grant usage on schema local_db to authenticated;

begin;
insert into auth.users (id, email) values ('00000000-0000-4000-8000-000000000001', 'teacher0@example.test');
select set_config('request.jwt.claims',
    '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","email":"teacher0@example.test"}', true);
set local role authenticated;
select public.bootstrap_teacher('teacher0@example.test', 'Teacher 0');
select local_db.make_class(n) from generate_series(1, 4) n;
commit;
