-- The class the student route tests use (tests/db/student-routes.mjs). Loaded
-- after the security rule tests have run, into the same throwaway database.
--
-- rls_test.seed_student_page(teacher) makes, as that teacher and through the
-- app's own functions, a class with the student page, Send Work, Reflect on
-- Feedback and My Learning on, two students with birthdays, and the pieces
-- the journeys need: one for photos, one for typed work, one graded and
-- returned, a quiz, a piece for groups, one for recordings and a link, a
-- questionnaire, a bulletin with a photo, and a handout of each kind. A file
-- the teacher uploads is put where Storage would put it (rls_test.put_object,
-- as postgres) before the app's finish call. It answers with the ids it made.

-- A file in a bucket, as Storage records it once an upload lands: the row the app's functions look for.
create function rls_test.put_object(p_bucket text, p_path text, p_size bigint, p_mime text) returns void
language sql
as $$
    insert into storage.buckets (id, name) values (p_bucket, p_bucket) on conflict do nothing;
    delete from storage.objects where bucket_id = p_bucket and name = p_path;
    insert into storage.objects (bucket_id, name, metadata)
    values (p_bucket, p_path, jsonb_build_object('size', p_size, 'mimetype', p_mime));
$$;

create function rls_test.seed_student_page(p_uid uuid) returns jsonb
language plpgsql
as $$
declare
    _claims text := json_build_object('sub', p_uid, 'role', 'authenticated')::text;
    _r jsonb;
    c uuid; e1 uuid; e2 uuid; cat uuid;
    a_photo uuid; a_write uuid; a_graded uuid; a_quiz uuid; a_team uuid; a_rec uuid; a_hand uuid;
    q uuid; qq uuid; quiz_q uuid; quiz_tf uuid; pic uuid; _quiz jsonb; bl uuid; blf uuid; h_pdf uuid; h_file uuid;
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

    -- Send Work, Unsend, Replace and a revision: photos.
    a_photo := public.create_assessment(c, 'Photo Lab', cat, p_idempotency_key => gen_random_uuid());
    perform public.set_assessment_student_work(a_photo, jsonb_build_object('students_send', 'photos'), gen_random_uuid());

    -- Write Your Work: typed work only.
    a_write := public.create_assessment(c, 'Essay', cat, p_idempotency_key => gen_random_uuid());
    perform public.set_assessment_student_work(a_write, jsonb_build_object('students_send', 'photos',
        'takes_photos', false, 'takes_writing', true), gen_random_uuid());

    -- Reflect on Feedback: a score, returned to the first student.
    a_graded := public.create_assessment(c, 'Graded Lab', cat, p_score_mode => 'points', p_max_points => 10,
                                         p_idempotency_key => gen_random_uuid());
    perform public.upsert_score(e1, a_graded, 8, null);
    perform public.save_score_comment(e1, a_graded, 'Good start');
    perform public.return_grades(a_graded, array[e1], gen_random_uuid());

    -- A quiz with Corrections on: a Text question with a picture, and a True or False one. Saved once to make the
    -- quiz, the picture uploaded to it, then saved with the picture on the first question.
    a_quiz := public.create_assessment(c, 'Quiz', cat, p_score_mode => 'points', p_max_points => 3,
                                       p_idempotency_key => gen_random_uuid());
    _quiz := jsonb_build_object(
        'shuffle_questions', false, 'shuffle_choices', false, 'tries', 1, 'counts', 'best', 'shows', 'answers',
        'add_total', false, 'after_due', 'keep', 'accept_until', null, 'updated_at', null, 'passages', '[]'::jsonb,
        'corrections', 'half',
        'questions', jsonb_build_array(
            jsonb_build_object('kind', 'text', 'prompt', 'Explain', 'points', 2, 'tag_id', null,
                               'key', jsonb_build_object('answer', null, 'why', 'Because')),
            jsonb_build_object('kind', 'true_false', 'prompt', 'Plants make food', 'points', 1, 'tag_id', null,
                               'key', jsonb_build_object('answer', true, 'why', 'Photosynthesis'))));
    _r := public.save_quiz(a_quiz, _quiz, gen_random_uuid());
    quiz_q := _r->'questions'->0->>'id';
    quiz_tf := _r->'questions'->1->>'id';
    pic := gen_random_uuid();
    perform public.start_quiz_picture_upload(a_quiz, pic, 'A leaf', 'image/jpeg', 1000, gen_random_uuid());
    perform set_config('role', 'none', true);
    perform rls_test.put_object('quiz-pictures', public._quiz_picture_path(c, a_quiz, pic, 'image/jpeg'), 1000, 'image/jpeg');
    perform set_config('role', 'authenticated', true);
    perform public.finish_quiz_picture_upload(pic, gen_random_uuid());
    _quiz := jsonb_set(_quiz, '{questions}', jsonb_build_array(
        (_quiz->'questions'->0) || jsonb_build_object('id', quiz_q, 'body', jsonb_build_object('picture', pic)),
        (_quiz->'questions'->1) || jsonb_build_object('id', quiz_tf)));
    perform public.save_quiz(a_quiz, _quiz || jsonb_build_object('updated_at', _r->'quiz'->'updated_at'), gen_random_uuid());

    -- Work Together: a piece students make their own groups for.
    a_team := public.create_assessment(c, 'Group Poster', cat, p_idempotency_key => gen_random_uuid());
    perform public.set_assessment_student_work(a_team, jsonb_build_object('students_send', 'photos'), gen_random_uuid());
    perform public.set_assessment_recording(a_team, jsonb_build_object('self_groups', 'yes'), gen_random_uuid());

    -- Recordings and a link.
    a_rec := public.create_assessment(c, 'Oral Report', cat, p_idempotency_key => gen_random_uuid());
    perform public.set_assessment_student_work(a_rec, jsonb_build_object('students_send', 'photos',
        'takes_photos', false, 'takes_writing', false, 'takes_recording', true, 'takes_link', true), gen_random_uuid());

    -- A questionnaire, on.
    q := (public.upsert_questionnaire(c, 'about_me', 'About Me',
           p_questions => jsonb_build_array(jsonb_build_object('prompt', 'What do you like?', 'kind', 'text')),
           p_idempotency_key => gen_random_uuid()))->>'id';
    select id into qq from public.question where questionnaire_id = q limit 1;

    -- A bulletin with a photo: posted once its page is in its bucket.
    _r := public.post_bulletin(c, jsonb_build_object('kind', 'announcement', 'body', 'Field trip Friday', 'reactions_on', true),
            jsonb_build_array(jsonb_build_object('kind', 'photo', 'title', 'Map', 'pages', 1)), gen_random_uuid());
    bl := _r->'bulletin'->>'id';
    blf := _r->'bulletin'->'files'->0->>'id';
    perform set_config('role', 'none', true);
    perform rls_test.put_object('bulletin-files', fv_private.bulletin_file_path(c, blf, 1), 1000, 'image/jpeg');
    perform set_config('role', 'authenticated', true);
    perform public.finish_bulletin_file(blf, gen_random_uuid());

    -- Handouts on a piece: a PDF's pages (with its original) and a web page file.
    a_hand := public.create_assessment(c, 'Reading', cat, p_idempotency_key => gen_random_uuid());
    h_pdf := (public.start_handout_upload(a_hand, 'Chapter 1', 1, gen_random_uuid()))->>'id';
    perform set_config('role', 'none', true);
    perform rls_test.put_object('student-photos', public._handout_path(c, h_pdf, 1), 1000, 'image/jpeg');
    perform set_config('role', 'authenticated', true);
    perform public.finish_handout_upload(h_pdf, gen_random_uuid());
    perform public.start_handout_original(h_pdf, 2000, gen_random_uuid());
    perform set_config('role', 'none', true);
    perform rls_test.put_object('handout-files', public._handout_original_path(c, h_pdf), 2000, 'application/pdf');
    perform set_config('role', 'authenticated', true);
    perform public.finish_handout_original(h_pdf, gen_random_uuid());
    h_file := (public.start_handout_file(a_hand, 'Notes', 'html', 500, gen_random_uuid()))->>'id';
    perform set_config('role', 'none', true);
    perform rls_test.put_object('handout-files', public._handout_file_path(c, h_file, 'html'), 500, 'text/html');
    perform set_config('role', 'authenticated', true);
    perform public.finish_handout_file(h_file, gen_random_uuid());

    perform set_config('role', 'none', true);
    return jsonb_build_object('course', c, 'e1', e1, 'e2', e2, 'category', cat, 'a_photo', a_photo,
        'a_write', a_write, 'a_graded', a_graded, 'a_quiz', a_quiz, 'quiz_q', quiz_q, 'quiz_tf', quiz_tf, 'picture', pic, 'a_team', a_team,
        'a_rec', a_rec, 'a_hand', a_hand, 'q', q, 'qq', qq, 'bulletin', bl, 'bulletin_file', blf,
        'h_pdf', h_pdf, 'h_file', h_file);
end;
$$;
