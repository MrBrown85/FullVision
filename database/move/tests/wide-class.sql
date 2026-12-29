-- A bigger made-up class for the comparison of grades: every way of scoring, many students, and gaps, statuses, signs and
-- totals of their own, the same each time it is made. p_kind picks its settings.
create function rls_test.wide(p_teacher uuid, p_kind integer) returns uuid
language plpgsql set search_path = 'public' as $$
declare
    c uuid := gen_random_uuid();  s uuid := gen_random_uuid();  cats uuid[];  tags uuid[] := '{}';  crits uuid[] := '{}';  own_crits uuid[] := '{}';
    r uuid := gen_random_uuid();  r2 uuid := gen_random_uuid();  sec uuid;  id_ uuid;  st uuid;  e uuid;  f uuid := gen_random_uuid();  i integer;  a record;  k uuid;  roll float;
begin
    perform setseed(0.1 * p_kind);
    set local session_replication_role = replica;
    insert into course (id, teacher_id, name, grade_level, grading_system, calc_method, decay_weight, recent_score_limit, level_order, category_weights, round_percent,
                        folders_count_as_one, courses_count_equally, reporting_terms, student_page_enabled, return_grades)
    values (c, p_teacher, 'Wide ' || p_kind, case when p_kind = 1 then '9' else '11' end, (array['proficiency', 'both', 'letter'])[p_kind],
            (array['mostRecent', 'average', 'decayingAvg'])[p_kind], 0.7, case when p_kind = 2 then 4 end, 'desc', case when p_kind = 2 then '{"written": 3}'::jsonb end,
            p_kind = 2, p_kind <> 3, p_kind = 3, jsonb_build_array(jsonb_build_object('ordinal', 1, 'label', 'Term 1', 'starts_on', '2026-09-08', 'ends_on', '2026-12-04'),
                                                                   jsonb_build_object('ordinal', 2, 'label', 'Term 2', 'starts_on', '2026-12-07', 'ends_on', '2027-03-12')), true, 'on_return');
    insert into course_sync_cursor (course_id) values (c) on conflict do nothing;
    cats := array[gen_random_uuid(), gen_random_uuid()];
    insert into category (id, course_id, name, weight, display_order, calc_mode) values (cats[1], c, 'Tests', 60, 0, 'points'), (cats[2], c, 'Class Work', 40, 1, 'percent');
    insert into subject (id, course_id, name, display_order) values (s, c, 'One', 0), (gen_random_uuid(), c, 'Two', 1);
    insert into competency_group (id, course_id, name, display_order, counts_as_one) values (f, c, 'Folder', 0, true);
    for i in 1..6 loop
        sec := gen_random_uuid();  id_ := gen_random_uuid();
        insert into section (id, course_id, subject_id, competency_group_id, name, display_order, color)
        values (sec, c, (select x.id from subject x where x.course_id = c and x.display_order = i % 2), case when i < 3 then f end, 'Heading ' || i, i, '#33669' || i);
        insert into tag (id, section_id, label, code, i_can_text) values (id_, sec, 'Competency ' || i, 'C' || i, 'I can ' || i);
        tags := tags || id_;
    end loop;
    insert into rubric (id, course_id, name, created_at) values (r, c, 'Four levels', '2026-09-01');
    insert into rubric (id, course_id, name, created_at, scale) values (r2, c, 'Own levels', '2026-09-02', '[{"k": 1, "name": "Not Yet", "level": 1, "mod": 0},
        {"k": 2, "name": "Nearly", "level": 2, "mod": 1}, {"k": 3, "name": "There", "level": 3, "mod": 0}, {"k": 4, "name": "Past It", "level": 4, "mod": 1}]');
    for i in 1..5 loop
        id_ := gen_random_uuid();
        insert into criterion (id, rubric_id, name, display_order, weight) values (id_, case when i < 4 then r else r2 end, 'Row ' || i, i, case when i = 2 then 2 else 1 end);
        insert into criterion_tag values (id_, tags[i]);
        if i = 3 then insert into criterion_tag values (id_, tags[6]); end if;
        if i < 4 then crits := crits || id_; else own_crits := own_crits || id_; end if;
    end loop;
    for i in 1..32 loop
        id_ := gen_random_uuid();
        insert into assessment (id, course_id, title, category_id, date_assigned, due_date, display_order, score_mode, max_points, weight, evidence_type, rubric_id, is_draft)
        values (id_, c, 'Work ' || i, case when i % 7 = 0 then null else cats[1 + i % 2] end, date '2026-09-10' + i * 4, date '2026-09-15' + i * 4, i,
                (array['proficiency', 'points', 'proficiency', 'complete', 'proficiency', 'points', 'proficiency', 'proficiency'])[1 + i % 8],
                case when i % 8 in (1, 5) then 10 + i when i % 8 = 3 then 1 end, case when i % 9 = 0 then 2 when i % 11 = 0 then 0.5 else 1 end, case when i % 3 = 0 then 'written' end,
                case i % 8 when 2 then r when 6 then r2 end, i = 31);
        -- Points and Complete work on one competency at most: on two or more, today loses all but the first (left as it is).
        if i % 8 in (2, 6) then
            insert into assessment_tag select distinct id_, g.tag_id from criterion x join criterion_tag g on g.criterion_id = x.id where x.rubric_id = case i % 8 when 2 then r else r2 end;
        elsif i % 8 <> 7 then
            insert into assessment_tag select id_, tags[1 + (i + x) % 6] from generate_series(0, case when i % 8 in (0, 4) then 1 else 0 end) x;
        end if;
    end loop;
    for i in 1..24 loop
        st := gen_random_uuid();  e := gen_random_uuid();
        insert into student (id, teacher_id, first_name, last_name) values (st, p_teacher, 'First' || i, 'Last' || lpad(i::text, 2, '0'));
        insert into enrollment (id, student_id, course_id, roster_position, enrolled_at) values (e, st, c, i, '2026-09-08');
        for a in select * from assessment where course_id = c loop
            roll := random();
            continue when roll < 0.12;   -- nothing there yet
            if roll < 0.18 then
                insert into score (enrollment_id, assessment_id, course_id, status) values (e, a.id, c, 'NS');
            elsif roll < 0.23 then
                insert into score (enrollment_id, assessment_id, course_id, status) values (e, a.id, c, 'EXC');
            elsif a.score_mode in ('points', 'complete') then
                insert into score (enrollment_id, assessment_id, course_id, value, status, out_of)
                values (e, a.id, c, case when a.score_mode = 'complete' then round(random())::int else round((random() * a.max_points * 1.1)::numeric, 1) end,
                        case when roll > 0.93 then 'LATE' end, case when a.score_mode = 'points' and roll > 0.9 then a.max_points + 5 end);
            elsif a.rubric_id is not null then
                foreach k in array case when a.rubric_id = r then crits else own_crits end loop
                    continue when random() < 0.1;
                    roll := 1 + floor(random() * 4);
                    insert into rubric_score (enrollment_id, assessment_id, course_id, criterion_id, value, modifier) values (e, a.id, c, k, roll::int,
                        case when a.rubric_id = r2 then case when roll in (2, 4) then 1 else 0 end   -- a level of its own is one of its own
                             when random() < 0.2 and roll < 4 then 1 when random() < 0.2 and roll > 1 then -1 else 0 end);
                end loop;
            elsif exists (select 1 from assessment_tag x where x.assessment_id = a.id) then
                for k in select tag_id from assessment_tag x where x.assessment_id = a.id loop
                    continue when random() < 0.1;
                    roll := 1 + floor(random() * 4);
                    insert into tag_score (enrollment_id, assessment_id, course_id, tag_id, value, modifier) values (e, a.id, c, k, roll::int,
                        case when random() < 0.2 and roll < 4 then 1 when random() < 0.2 and roll > 1 then -1 else 0 end);
                end loop;
            else
                insert into score (enrollment_id, assessment_id, course_id, value, modifier) values (e, a.id, c, 1 + floor(random() * 4), 0);
            end if;
        end loop;
        if i % 6 = 0 then
            insert into section_override (enrollment_id, section_id, level, reason) select e, x.id, 1 + i % 4, 'By hand' from section x where x.course_id = c and x.display_order = 1 + i / 6;
        end if;
        insert into grade_return (enrollment_id, assessment_id, is_draft, returned_at, working_copy)
        select e, x.id, x.display_order % 3 = 0, case when x.display_order % 3 <> 0 then timestamptz '2026-12-20 12:00+00' end, _grade_copy(e, x.id)
          from assessment x where x.course_id = c and _grade_copy(e, x.id) is not null;
    end loop;
    set local session_replication_role = origin;
    return c;
end;
$$;
