-- The save tests' made-up teacher and one made-up class (e2e-saves/README.md), made through the app's own write functions
-- so every row is one the app could have written, as tests/db/seed.sql does. No real person is here.
--
-- The teacher's sign-in must be there first: on this computer local-database.js makes it, and on a Supabase branch it is
-- added by hand (Authentication, Add user). Run it once, as postgres. Run again, it makes the class anew.

begin;

do $guard$
begin
    -- The live database has teachers. A branch or a local copy has this one at most.
    if exists (select 1 from public.teacher where email <> 'teacher.saves@example.com') then
        raise exception 'This database has other teachers. The save tests'' class goes only in an empty one. Nothing was changed.';
    end if;
    if not exists (select 1 from auth.users where email = 'teacher.saves@example.com') then
        raise exception 'Add the sign-in teacher.saves@example.com first. Nothing was changed.';
    end if;
end
$guard$;

delete from public.course c using public.teacher t where t.id = c.teacher_id and t.email = 'teacher.saves@example.com';
delete from public.student s using public.teacher t where t.id = s.teacher_id and t.email = 'teacher.saves@example.com';

select set_config('request.jwt.claims',
    json_build_object('sub', id, 'role', 'authenticated', 'email', email)::text, true) is not null as signed_in
  from auth.users where email = 'teacher.saves@example.com';
set local role authenticated;

do $seed$
declare
    c uuid; subj uuid; cat uuid; sec uuid; plan uuid; ask uuid; lab uuid; e uuid; a uuid; crit uuid; k int := 0; r jsonb;
begin
    perform public.bootstrap_teacher('teacher.saves@example.com', 'Ms. Saves');
    c := public.create_course(p_name => 'Science 8 Saves', p_grade_level => '8', p_subjects => array['Science'],
                              p_grading_system => 'both', p_idempotency_key => gen_random_uuid());
    -- Grades are held until they are returned, for Return and Take Back.
    perform public.update_course(c, '{"student_page_enabled": true, "return_grades": "on_return"}'::jsonb);
    select id into subj from public.subject where course_id = c;
    cat := public.upsert_category(null, c, 'Class Work', 100, 0, gen_random_uuid());
    sec := public.upsert_section(null, subj, 'Planning', '#336699', null, 0, gen_random_uuid());
    plan := public.upsert_tag(null, sec, 'Plan an Experiment', 'PC1', 'I can plan an experiment', 0, gen_random_uuid());
    sec := public.upsert_section(null, subj, 'Questioning', '#993366', null, 1, gen_random_uuid());
    ask := public.upsert_tag(null, sec, 'Ask Questions', 'QP1', 'I can ask questions', 0, gen_random_uuid());
    lab := public.upsert_rubric(null, c, 'Lab Rubric', jsonb_build_array(
             jsonb_build_object('name', 'Method', 'level_3_descriptor', 'Clear steps', 'linked_tag_ids', jsonb_build_array(plan)),
             jsonb_build_object('name', 'Question', 'level_3_descriptor', 'Can be tested', 'linked_tag_ids', jsonb_build_array(ask))),
           null, gen_random_uuid());

    perform public.create_student_and_enroll(c, 'Ada', 'Birch', p_student_number => '9000001', p_idempotency_key => gen_random_uuid());
    perform public.create_student_and_enroll(c, 'Ben', 'Cedar', p_student_number => '9000002', p_idempotency_key => gen_random_uuid());
    perform public.create_student_and_enroll(c, 'Cleo', 'Dale', p_student_number => '9000003', p_idempotency_key => gen_random_uuid());
    -- No test marks Dev's work, so nothing of his waits to be returned when his report prints.
    perform public.create_student_and_enroll(c, 'Dev', 'Elm', p_student_number => '9000004', p_idempotency_key => gen_random_uuid());

    perform public.create_assessment(c, 'Points Quiz', cat, p_score_mode => 'points', p_max_points => 20,
              p_date_assigned => current_date - 20, p_idempotency_key => gen_random_uuid());
    perform public.create_assessment(c, 'Rubric Lab', cat, p_rubric_id => lab, p_tag_ids => array[plan, ask],
              p_date_assigned => current_date - 15, p_idempotency_key => gen_random_uuid());
    a := public.create_assessment(c, 'Delete Me Quiz', cat, p_score_mode => 'points', p_max_points => 10,
              p_date_assigned => current_date - 10, p_idempotency_key => gen_random_uuid());
    -- Every student has a score on it, for the delete and its restore.
    for e in select id from public.enrollment where course_id = c order by roster_position, id loop
        k := k + 1;
        perform public.upsert_score(e, a, 5 + k, null);
        perform public.save_score_comment(e, a, 'Kept words ' || k);
    end loop;
    -- Returned, so there is a grade to report.
    perform public.return_grades(a, array(select id from public.enrollment where course_id = c), gen_random_uuid());
end
$seed$;

commit;
