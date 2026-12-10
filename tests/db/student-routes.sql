-- The class the student route tests use (tests/db/student-routes.mjs). Loaded
-- after the security rule tests have run, into the same throwaway database.
--
-- rls_test.seed_student_page(teacher) makes, as that teacher and through the
-- app's own functions, a class with the student page on, Send Work on and
-- Reflect on Feedback on, two students with birthdays, and the pieces the
-- journeys need. A row the app writes only from somewhere the tests cannot
-- reach (a file's pages ready in Storage) is written as postgres. It answers
-- with the ids it made.

create function rls_test.seed_student_page(p_uid uuid) returns jsonb
language plpgsql
as $$
declare
    _claims text := json_build_object('sub', p_uid, 'role', 'authenticated')::text;
    _r jsonb;
    c uuid; e1 uuid; e2 uuid; cat uuid;
begin
    perform set_config('request.jwt.claims', _claims, true);
    perform set_config('role', 'authenticated', true);

    c := public.create_course(p_name => 'Route Class', p_grading_system => 'both', p_idempotency_key => gen_random_uuid());
    perform public.update_course(c, jsonb_build_object('student_page_enabled', true, 'return_grades', 'on_return'));
    perform public.set_course_send_work(c, jsonb_build_object('send_work', true), gen_random_uuid());
    perform public.set_course_feedback_options(c, jsonb_build_object('reflect_on_feedback', true,
                                                                     'show_my_learning', true), gen_random_uuid());
    _r := public.create_student_and_enroll(c, 'Robin', 'Route', p_student_number => 'R1001',
            p_date_of_birth => date '2011-02-03', p_idempotency_key => gen_random_uuid());
    e1 := _r->>'enrollment_id';
    _r := public.create_student_and_enroll(c, 'Sasha', 'Route', p_student_number => 'R1002',
            p_date_of_birth => date '2011-04-05', p_idempotency_key => gen_random_uuid());
    e2 := _r->>'enrollment_id';
    cat := public.upsert_category(null, c, 'Work', 100, 0, gen_random_uuid());

    perform set_config('role', 'none', true);
    return jsonb_build_object('course', c, 'e1', e1, 'e2', e2, 'category', cat);
end;
$$;
