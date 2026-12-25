-- One teacher's class, for the security rule tests (tests/db/run.mjs).
-- Loaded after tests/db/helpers.sql into the throwaway rebuilt database.
--
-- rls_test.seed(id, email, mark) makes a sign-in account, then, acting as
-- that teacher, makes a class through the app's own write functions: two
-- students, an assessment of each scoring kind with scores, a rubric, an
-- observation, a term rating, a goal, a reflection and the rest. Rows the
-- app writes only from the student page or the edge functions are inserted
-- directly as postgres. Every text the teacher types starts with `mark`
-- ('Alpha' or 'Bravo'), so a test can spot the other teacher's words.
-- It answers with the ids it made, by kind.

create function rls_test.seed(p_uid uuid, p_email text, p_mark text) returns jsonb
language plpgsql
as $$
declare
    _claims text := json_build_object('sub', p_uid, 'role', 'authenticated', 'email', p_email)::text;
    _ids    jsonb := jsonb_build_object('teacher', p_uid);
    _r      jsonb;
    c uuid; subj uuid; st1 uuid; st2 uuid; e1 uuid; e2 uuid; cat uuid; md uuid; cg uuid; sec uuid; tg uuid;
    rub uuid; crit uuid; chk uuid; a_pts uuid; a_prof uuid; a_rub uuid; a_dib uuid; ctag uuid; otpl uuid;
    obs uuid; tr uuid; q uuid; qq uuid; resp uuid; ri uuid; gu uuid; ct uuid; rt uuid; res uuid;
    sec2 uuid; ho uuid; sub2 uuid; sf2 uuid; qz uuid; qa uuid; qp uuid := gen_random_uuid();
    fup uuid; bl uuid; blf uuid; qpic uuid;
    sub uuid; sf uuid; card uuid; rr uuid; sc uuid; nt uuid; ds uuid; fr uuid;
    a_grp uuid := gen_random_uuid();
    r_grp uuid := gen_random_uuid();
    r_gone uuid;
    hex64 text := encode(sha256(convert_to(p_mark, 'utf8')), 'hex');
begin
    insert into auth.users (id, email) values (p_uid, p_email);

    -- As the teacher, through the app's own functions.
    perform set_config('request.jwt.claims', _claims, true);
    perform set_config('role', 'authenticated', true);

    perform public.bootstrap_teacher(p_email, p_mark || ' Teacher');
    c := public.create_course(p_name => p_mark || ' Science 9', p_subjects => array[p_mark || ' Science'],
                              p_grading_system => 'both', p_idempotency_key => gen_random_uuid());
    select id into subj from public.subject where course_id = c;
    _r := public.create_student_and_enroll(c, p_mark || ' Ada', p_mark || ' Lovelace',
            p_student_number => p_mark || '1001', p_date_of_birth => date '2011-01-01',
            p_idempotency_key => gen_random_uuid());
    st1 := _r->>'student_id'; e1 := _r->>'enrollment_id';
    _r := public.create_student_and_enroll(c, p_mark || ' Bo', p_mark || ' Diddley');
    st2 := _r->>'student_id'; e2 := _r->>'enrollment_id';

    cat := public.upsert_category(null, c, p_mark || ' Tests', 100, 0, gen_random_uuid());
    md := public.upsert_module(null, c, p_mark || ' Unit', '#336699', 0, gen_random_uuid());
    cg := public.upsert_competency_group(null, c, p_mark || ' Group', '#336699', 0, gen_random_uuid());
    sec := public.upsert_section(null, subj, p_mark || ' Questioning', '#336699', cg, 0, gen_random_uuid());
    tg := public.upsert_tag(null, sec, p_mark || ' Ask questions', 'Q1', p_mark || ' I can ask', 0, gen_random_uuid());
    rub := public.upsert_rubric(null, c, p_mark || ' Rubric',
             jsonb_build_array(jsonb_build_object('name', p_mark || ' Criterion',
                 'level_3_descriptor', p_mark || ' Meets', 'linked_tag_ids', jsonb_build_array(tg),
                 'checks', jsonb_build_array(jsonb_build_object('level', 3, 'label', p_mark || ' Check')))),
             r_grp, gen_random_uuid(), 'advanced', jsonb_build_array(tg));
    select id into crit from public.criterion where rubric_id = rub;
    select id into chk from public.criterion_check where criterion_id = crit;

    a_pts := public.create_assessment(c, p_mark || ' Quiz', cat, p_score_mode => 'points', p_max_points => 10,
               p_module_id => md, p_tag_ids => array[tg], p_copy_group => a_grp, p_idempotency_key => gen_random_uuid());
    a_prof := public.create_assessment(c, p_mark || ' Skill', cat, p_tag_ids => array[tg]);
    a_rub := public.create_assessment(c, p_mark || ' Lab', cat, p_rubric_id => rub, p_tag_ids => array[tg]);
    a_dib := public.create_assessment(c, p_mark || ' Reading', p_score_mode => 'dibels');
    -- A rubric in Recently Deleted, with what its assessment lost.
    r_gone := public.upsert_rubric(null, c, p_mark || ' Deleted Rubric',
             jsonb_build_array(jsonb_build_object('name', p_mark || ' Criterion')), null, gen_random_uuid());
    perform public.create_assessment(c, p_mark || ' Essay', cat, p_rubric_id => r_gone);
    perform public.delete_rubric(r_gone, gen_random_uuid(), 0);

    perform public.upsert_score(e1, a_pts, 8, null);
    perform public.upsert_score(e1, a_pts, 9, null);
    perform public.save_score_comment(e1, a_pts, p_mark || ' Nice work');
    perform public.save_score_report_note(e1, a_pts, p_mark || ' Report note', gen_random_uuid());
    perform public.upsert_tag_score(e1, a_prof, tg, 3, null, p_mark || ' Tag comment');
    perform public.upsert_rubric_score(e1, a_rub, crit, 3, null, p_mark || ' Rubric comment', null);
    perform public.set_rubric_check(e1, a_rub, chk, true);
    perform public.set_rubric_printed(e1, a_rub, p_mark || 'hash', now(), gen_random_uuid());
    perform public.upsert_dibels_score(e1, a_dib, 'boy', 50, 2, 10, 1);
    select id into sc from public.score where enrollment_id = e1 and assessment_id = a_pts;

    ctag := public.create_custom_tag(c, p_mark || ' Custom', gen_random_uuid());
    otpl := public.upsert_observation_template(null, c, p_mark || ' Template', 'strength', null, 0, gen_random_uuid());
    obs := public.create_observation(c, p_mark || ' Observed', 'strength', null, a_prof, array[e1], array[tg],
             array[ctag], gen_random_uuid(), null, null, otpl);
    -- A follow-up under it, once 2026111703 is applied (until then the function is missing).
    if to_regprocedure('public.create_observation_follow_up(uuid,text,text,uuid,timestamptz)') is not null then
        execute 'select public.create_observation_follow_up($1, $2, $3, gen_random_uuid())'
           into fup using obs, p_mark || ' Followed up', 'called_home';
    end if;
    perform public.save_term_rating(e1, 1, jsonb_build_object(
        'narrative_html', p_mark || ' Narrative', 'work_habits_rating', 3,
        'dimensions', jsonb_build_array(jsonb_build_object('section_id', sec, 'rating', 3)),
        'strength_tags', jsonb_build_array(tg), 'growth_tags', jsonb_build_array(tg),
        'mention_observations', jsonb_build_array(obs), 'mention_assessments', jsonb_build_array(a_pts)));
    perform public.save_term_attendance(e1, 1, 2, 1);
    select id into tr from public.term_rating where enrollment_id = e1 and term = 1;
    perform public.upsert_goal(e1, sec, p_mark || ' Goal');
    perform public.upsert_reflection(e1, sec, p_mark || ' Reflection', 3);
    perform public.upsert_note(e1, p_mark || ' Note', gen_random_uuid());
    perform public.set_student_note(e1, p_mark || ' Note', gen_random_uuid()); -- one row, and its time in note_state
    select id into nt from public.note where enrollment_id = e1;
    perform public.upsert_section_override(e1, sec, 3, p_mark || ' Reason');
    perform public.upsert_core_self_assessment(e1, 'CT', 'T1', 3, p_mark || ' Core body', p_mark || ' Core goal');
    perform public.set_no_school_day(c, date '2026-12-18', true, array[a_pts], jsonb_build_array(jsonb_build_object('note', p_mark || ' Day'))); -- server-move-2:no_school_day
    perform public.note_quiz_written(a_pts, jsonb_build_array(jsonb_build_object('enrollment_id', e1, 'target', 'points', 'mark', jsonb_build_object('note', p_mark || ' Mark')))); -- server-move-2:quiz_written_mark
    perform public.set_bank_offer(e1, 'term-1', p_mark || ' Student', jsonb_build_array(jsonb_build_object('text', p_mark || ' Sentence.'))); -- server-move-2:bank_offer_and_review
    perform public.set_bank_answer(e1, 'term-1', 0, 'kept'); -- server-move-2:bank_offer_and_review
    perform public.set_bank_review_status(c, 'term-1', 'later'); -- server-move-2:bank_offer_and_review
    perform public.bulk_attendance(array[e1], current_date, 'absent');
    gu := (public.upsert_guardian(st1, p_mark || ' Parent', 'parent', 'parent@example.test', null, 'en',
            null, null, null, gen_random_uuid()))->>'id';
    q := (public.upsert_questionnaire(c, 'about_me', p_mark || ' About Me',
           p_questions => jsonb_build_array(jsonb_build_object('prompt', p_mark || ' Question', 'kind', 'text')),
           p_idempotency_key => gen_random_uuid()))->>'id';
    select id into qq from public.question where questionnaire_id = q limit 1;
    ct := (public.save_comment_template(p_mark || ' did well', '[]'::jsonb, '{}'::jsonb, null, 0, gen_random_uuid()))->>'id';
    rt := (public.save_report_template(p_mark || ' Report', jsonb_build_object('front', '[]'::jsonb), null, gen_random_uuid()))->>'id';
    perform public.save_competency_descriptors(jsonb_build_array(
        jsonb_build_object('key', p_mark || ' competency', 'level', 3, 'text', p_mark || ' Descriptor')));
    perform public.submit_support_report('gradebook', p_mark || ' Help', 'test browser', '1', gen_random_uuid());
    _r := public.create_report_issue(c, 1, p_mark || ' Term 1', 'letter', jsonb_build_object('front', '[]'::jsonb),
            jsonb_build_array(jsonb_build_object('enrollment_id', e1, 'html', p_mark || ' Report html')),
            gen_random_uuid());
    select id into ri from public.report_issue where course_id = c;
    perform public.add_assessment_link(a_prof, 'https://example.test/' || p_mark, p_mark || ' Link', gen_random_uuid());
    select id into res from public.assessment_resource where assessment_id = a_prof;
    perform public.return_grades(a_pts, array[e1], gen_random_uuid());
    -- A quiz on the points piece, once 2026111804 is applied (until then the function is missing).
    if to_regprocedure('public.save_quiz(uuid,jsonb,uuid)') is not null then
        execute 'select public.save_quiz($1, $2, gen_random_uuid())' into _r using a_pts, jsonb_build_object(
            'shuffle_questions', true, 'shuffle_choices', true, 'tries', 1, 'counts', 'best', 'shows', 'answers',
            'add_total', false, 'after_due', 'keep', 'accept_until', null, 'updated_at', null,
            'passages', jsonb_build_array(jsonb_build_object('id', qp, 'title', p_mark || ' Passage', 'text', p_mark || ' Read this.')),
            'questions', jsonb_build_array(jsonb_build_object('kind', 'text', 'prompt', p_mark || ' Explain', 'points', 2,
                'tag_id', tg, 'passage_id', qp, 'key', jsonb_build_object('answer', null, 'why', p_mark || ' Because'))));
        qz := _r->'questions'->0->>'id';
    end if;
    sec2 := public.upsert_section(null, subj, p_mark || ' Removed', '#336699', cg, 1, gen_random_uuid());
    perform public.remove_section(sec2, gen_random_uuid());

    -- As postgres: rows only the student page or the edge functions write.
    perform set_config('role', 'none', true);

    insert into public.student_card (enrollment_id, code_hmac, pw_hmac, key_id, seq, works_until)
    values (e1, hex64, encode(sha256(convert_to(p_mark || 'pw', 'utf8')), 'hex'), '0000000a', 1, current_date + 30)
    returning id into card;
    insert into public.response (questionnaire_id, enrollment_id, via) values (q, e1, 'link') returning id into resp;
    insert into public.answer (response_id, question_id, value_text) values (resp, qq, p_mark || ' Answer');
    insert into public.submission (course_id, assessment_id, enrollment_id, version, state, intent, sent_by, note, sent_at)
    values (c, a_prof, e1, 1, 'sent', 'new', 'student', p_mark || ' Sent', now())
    returning id into sub;
    sf := gen_random_uuid();
    insert into public.submission_file (id, submission_id, page, path, thumb_path, bytes, thumb_bytes, declared_bytes,
                                        declared_thumb_bytes, width, height, sha256, rotation, added_by, link_dies_at)
    values (sf, sub, 1, c || '/' || sub || '/' || sf || '.jpg', c || '/' || sub || '/' || sf || '-thumb.jpg',
            1000, 100, 1000, 100, 800, 600, hex64, 0, 'student', now() + interval '1 day');
    insert into public.markup (file_id, course_id, assessment_id, enrollment_id, working, working_rev, working_at)
    values (sf, c, a_prof, e1, jsonb_build_object('note', p_mark || ' Markup'), 1, now());
    insert into public.markup_kept (file_id, submission_id, course_id, assessment_id, enrollment_id, page, width, height,
                                    rotation, added_by, working, working_rev, working_at, marked_at)
    values (gen_random_uuid(), sub, c, a_prof, e1, 1, 800, 600, 0, 'student',
            jsonb_build_object('note', p_mark || ' Kept'), 1, now(), now());
    insert into public.feedback_reflection (course_id, assessment_id, enrollment_id, makes_sense, question, sent_at)
    values (c, a_prof, e1, 'yes', p_mark || ' Student question', now())
    returning id into fr;
    insert into public.revision_request (course_id, assessment_id, enrollment_id, state, what_to_fix, keep_grade,
                                         first_submission_id, created_by)
    values (c, a_prof, e1, 'open', p_mark || ' Fix this', true, sub, p_uid)
    returning id into rr;
    -- A draft return, and a handout and a teacher's upload both still uploading.
    insert into public.grade_return (enrollment_id, assessment_id, is_draft, returned_at, returned_copy)
    values (e2, a_prof, true, now(), jsonb_build_object('note', p_mark || ' Draft'));
    if to_regclass('public.grade_return_take_back') is not null then   -- 2026121701: a grade taken back before
        execute 'insert into public.grade_return_take_back (enrollment_id, assessment_id, course_id, taken_back_by, returned_at, copy)
                 values ($1, $2, $3, $4, now(), jsonb_build_object(''note'', $5::text))' using e2, a_prof, c, p_uid, p_mark || ' Taken back';
    end if;
    insert into public.assessment_resource (assessment_id, course_id, kind, title, page_count, status, position)
    values (a_prof, c, 'pdf', p_mark || ' Handout', 2, 'uploading', 1)
    returning id into ho;
    insert into public.submission (course_id, assessment_id, enrollment_id, version, state, intent, sent_by)
    values (c, a_prof, e2, 1, 'sending', 'new', 'teacher')
    returning id into sub2;
    sf2 := gen_random_uuid();
    insert into public.submission_file (id, submission_id, page, path, thumb_path, bytes, thumb_bytes, declared_bytes,
                                        declared_thumb_bytes, width, height, sha256, rotation, added_by, link_dies_at)
    values (sf2, sub2, 1, c || '/' || sub2 || '/' || sf2 || '.jpg', c || '/' || sub2 || '/' || sf2 || '-thumb.jpg',
            1000, 100, 1000, 100, 800, 600, hex64, 0, 'teacher', now() + interval '1 day');
    insert into public.grade_return_repair_log (course_id, sqlstate, message) values (c, '00000', p_mark || ' Log');
    insert into public.photo_check_log (course_id, kind, n, detail) values (c, 'expired', 1, jsonb_build_object('m', p_mark));
    insert into public.photo_keep_check (course_id, checked_through, judged_choice) values (c, current_date, 'end_of_year');
    -- A student's draft, writing sent with the first submission, and a comment pinned to it, once 2026112702
    -- is applied (until then the tables are missing). Each body keeps the writing's rule: one paragraph.
    if to_regclass('public.writing_draft') is not null then
        execute 'insert into public.writing_draft (enrollment_id, assessment_id, course_id, body, plain, chars)
                 values ($1, $2, $3, jsonb_build_object(''v'', 1, ''blocks'', jsonb_build_array(jsonb_build_object(''t'', ''p'',
                         ''c'', jsonb_build_array(jsonb_build_object(''x'', $4::text))))), $4, length($4))'
           using e1, a_prof, c, p_mark || ' Draft writing';
        execute 'insert into public.submission_writing (submission_id, body, plain, chars)
                 values ($1, jsonb_build_object(''v'', 1, ''blocks'', jsonb_build_array(jsonb_build_object(''t'', ''p'',
                         ''c'', jsonb_build_array(jsonb_build_object(''x'', $2::text))))), $2, length($2))'
           using sub, p_mark || ' Sent writing';
        execute 'insert into public.writing_comments (submission_id, working, working_rev, working_at)
                 values ($1, jsonb_build_object(''comments'', jsonb_build_array(jsonb_build_object(''id'', ''c1'', ''start'', 0,
                         ''end'', 5, ''text'', $2::text))), 1, now())'
           using sub, p_mark || ' Comment';
    end if;
    -- The Word file the sent writing came from, once 2026113001 is applied (until then the table is missing).
    if to_regclass('public.submission_original') is not null then
        execute 'insert into public.submission_original (submission_id, course_id, path, status, bytes, sha256, added_by, ready_at)
                 values ($1, $2, $2::text || ''/'' || $1::text || ''.docx'', ''ready'', 1000, repeat(''c'', 64), ''student'', now())'
           using sub, c;
    end if;
    -- A recording's part, the recording sent with the first submission, a comment at a moment, a teacher's
    -- transcript and a link, once 2026120101 is applied (until then the tables are missing).
    if to_regclass('public.recording_part') is not null then
        execute 'insert into public.recording_part (id, course_id, assessment_id, enrollment_id, position, name, ms, keep, speakers,
                                                    mime, declared_bytes, bytes, status, path, request_id, ready_at)
                 select x, $1, $2, $3, 1, left($4, 30), 1000, ''[[0,1000]]''::jsonb, array[$3], ''audio/webm'', 100, 100, ''ready'',
                        $1::text || ''/'' || $2::text || ''/'' || $3::text || ''/'' || x::text, gen_random_uuid(), now()
                   from gen_random_uuid() x'
           using c, a_prof, e1, p_mark || ' Part';
        execute 'insert into public.submission_recording (submission_id, course_id, parts, ms, sent_by, request_id)
                 values ($1, $2, jsonb_build_array(jsonb_build_object(''id'', $4::text)), 1000, $3, gen_random_uuid())'
           using sub, c, e1, p_mark;
        execute 'insert into public.recording_comments (submission_id, comments, rev)
                 values ($1, jsonb_build_array(jsonb_build_object(''id'', ''a'', ''at'', 0, ''crit'', null, ''text'', $2::text)), 1)'
           using sub, p_mark || ' Comment';
        execute 'insert into public.recording_transcript (submission_id, transcript)
                 values ($1, jsonb_build_object(''lang'', ''en'', ''lines'', jsonb_build_array(jsonb_build_object(''at'', 0, ''part'', ''p'', ''text'', $2::text))))'
           using sub, p_mark || ' Words';
        execute 'insert into public.submission_link (submission_id, course_id, url, sent_by, request_id)
                 values ($1, $2, ''https://example.com/'' || md5($4), $3, gen_random_uuid())'
           using sub, c, e1, p_mark;
    end if;
    -- A take saved as it is recorded, once 2026120108 is applied (until then the table is missing).
    if to_regclass('public.recording_take') is not null then
        execute 'insert into public.recording_take (id, course_id, assessment_id, enrollment_id, mime, links_to, sizes, piece_ms)
                 values (gen_random_uuid(), $1, $2, $3, ''audio/webm'', 60, array[100], array[10000])'
           using c, a_prof, e1;
    end if;
    -- A group students made on the proficiency piece, its member and a join try, once 2026120103 is applied
    -- (until then the tables are missing). Asking, so the piece's own groups are left as they are.
    if to_regclass('public.assessment_team') is not null then
        execute 'with t as (insert into public.assessment_team (assessment_id, course_id, code, state, started_by)
                            values ($1, $2, ''BCDF'', ''asking'', $3) returning id, assessment_id, course_id)
                 insert into public.assessment_team_member (team_id, assessment_id, course_id, enrollment_id)
                 select t.id, t.assessment_id, t.course_id, $3 from t'
           using a_prof, c, e1;
        execute 'insert into student_submit.team_try (card_id) values ($1)' using card;
    end if;
    -- When the class was last opened, once 2026111704 is applied (until then the table is missing).
    if to_regclass('public.course_opened') is not null then
        execute 'insert into public.course_opened (course_id) values ($1) on conflict do nothing' using c;
    end if;
    -- A sticker code for the first student, once 2026111710 is applied (until then the table is missing).
    if to_regclass('public.scan_label') is not null then
        execute 'select fv_private.scan_label_new($1)' using e1;
    end if;
    -- A sent try at the quiz, with a Text answer (MQ2 writes these; 2026111804 only makes the tables).
    if qz is not null then
        execute 'insert into public.quiz_attempt (assessment_id, enrollment_id, try, question_order, started_at, sent_at)
                 values ($1, $2, 1, $3, now(), now()) returning id'
           into qa using a_pts, e1, jsonb_build_object('questions', jsonb_build_array(qz), 'choices', '{}'::jsonb);
        execute 'insert into public.quiz_answer (attempt_id, question_id, assessment_id, answer) values ($1, $2, $3, to_jsonb($4::text))'
           using qa, qz, a_pts, p_mark || ' Quiz answer';
        -- The teacher's word on that answer, once 2026120501 is applied (until then the table is missing).
        if to_regclass('public.quiz_review') is not null then
            execute 'insert into public.quiz_review (attempt_id, question_id, assessment_id, reason, note) values ($1, $2, $3, ''out'', $4)'
               using qa, qz, a_pts, p_mark || ' Quiz note';
        end if;
        -- A Writes Later day, once 2026120801 is applied (until then the table is missing).
        if to_regclass('public.quiz_write_later') is not null then
            execute 'insert into public.quiz_write_later (assessment_id, enrollment_id, course_id, write_on) values ($1, $2, $3, current_date + 3)'
               using a_pts, e1, c;
        end if;
        -- A picture on the quiz, once 2026120804 is applied (until then the table is missing).
        if to_regclass('public.quiz_picture') is not null then
            qpic := gen_random_uuid();
            execute 'insert into public.quiz_picture (id, assessment_id, course_id, description, mime, bytes, status) values ($1, $2, $3, $4, ''image/webp'', 10, ''ready'')'
               using qpic, a_pts, c, p_mark || ' Picture';
        end if;
        -- A fix of that answer, once 2026120802 is applied (until then the table is missing).
        if to_regclass('public.quiz_fix') is not null then
            execute 'insert into public.quiz_fix (attempt_id, question_id, assessment_id, answer, why) values ($1, $2, $3, to_jsonb($4::text), $5)'
               using qa, qz, a_pts, p_mark || ' Quiz fix', p_mark || ' What went wrong';
        end if;
    end if;
    -- A bulletin with a file, seen and reacted to, once 2026111801 is applied (until then the tables are missing).
    if to_regclass('public.bulletin') is not null then
        execute 'insert into public.bulletin (course_id, kind, body, posted_at) values ($1, ''announcement'', $2, now()) returning id'
           into bl using c, p_mark || ' Bulletin';
        execute 'insert into public.bulletin_file (course_id, bulletin_id, kind, title, page_count, position) values ($1, $2, ''pdf'', $3, 2, 1) returning id'
           into blf using c, bl, p_mark || ' Bulletin File';
        execute 'insert into public.bulletin_seen (bulletin_id, enrollment_id) values ($1, $2)' using bl, e1;
        -- Messages' thumbs_up once 2026121902 is applied, got_it before it.
        begin
            execute 'insert into public.bulletin_reaction (bulletin_id, enrollment_id, word) values ($1, $2, ''thumbs_up'')' using bl, e1;
        exception when check_violation then
            execute 'insert into public.bulletin_reaction (bulletin_id, enrollment_id, word) values ($1, $2, ''got_it'')' using bl, e1;
        end;
        if to_regclass('public.bulletin_reminder') is not null then
            execute 'insert into public.bulletin_reminder (bulletin_id, enrollment_id) values ($1, $2)' using bl, e2;
        end if;
        _ids := _ids || jsonb_build_object('bulletin', bl, 'bulletin_file', blf);
    end if;
    insert into public.submission_file_removal (bucket, path, course_id, reason, link_dies_at)
    values ('student-photos', c || '/' || p_mark || '-gone.jpg', c, 'test', now());
    insert into student_submit.attempt (route, outcome, ip_hash, code_id, course_id) values ('card', 'ok', p_mark, null, c);
    insert into student_submit.device_session (token_hash, expires_at) values (md5(p_mark || 'device'), now() + interval '1 day')
    returning id into ds;
    insert into student_submit.device_session_enrollment (session_id, enrollment_id, card_id) values (ds, e1, card);
    -- A teacher's phone asking for the App Icon Count, once 2026113002 is applied (until then the table is missing).
    if to_regclass('public.push_subscription') is not null then
        execute 'insert into public.push_subscription (teacher_id, endpoint, p256dh, auth) values ($1, $2, $3, $4)'
           using p_uid, 'https://fcm.googleapis.com/fcm/send/' || p_mark || '-teacher', 'B' || repeat('x', 86), repeat('a', 22);
    end if;
    insert into student_submit.send_log (card_id) values (card);
    insert into student_submit.write_log (card_id, kind) values (card, 'reflect');

    return _ids || jsonb_build_object(
        'course', c, 'subject', subj, 'student', st1, 'student2', st2, 'enrollment', e1, 'enrollment2', e2,
        'category', cat, 'module', md, 'competency_group', cg, 'section', sec, 'tag', tg, 'rubric', rub, 'rubric_deleted', r_gone,
        'criterion', crit, 'criterion_check', chk, 'assessment', a_pts, 'assessment_prof', a_prof,
        'assessment_rubric', a_rub, 'assessment_dibels', a_dib, 'score', sc, 'custom_tag', ctag,
        'observation_template', otpl, 'observation', obs, 'observation_follow_up', fup, 'term_rating', tr, 'note', nt, 'guardian', gu,
        'questionnaire', q, 'question', qq, 'response', resp, 'comment_template', ct, 'report_template', rt,
        'report_issue', ri, 'resource', res, 'submission', sub, 'submission_file', sf,
        'student_card', card, 'revision_request', rr, 'feedback_reflection', fr,
        'device_session', ds, 'assessment_copy_group', a_grp, 'rubric_copy_group', r_grp,
        'removed_section', sec2, 'handout', ho, 'enrollment2_submission', sub2, 'sending_file', sf2,
        'custom_tag_label', p_mark || ' Custom',
        'idempotency_key', (select key from public.fv_idempotency where teacher_id = p_uid limit 1))
        || jsonb_build_object('quiz_question', qz, 'quiz_attempt', qa, 'quiz_picture', qpic);
end;
$$;

-- The rows that belong to no one teacher (tests/db/table-owners.mjs, NO_TEACHER).
create function rls_test.seed_shared() returns void
language sql
as $$
    insert into public.questionnaire_template (id, kind, title, questions)
    values ('rls-test-template', 'about_me', 'Shared Template', '[]');
    insert into student_submit.card_key (one, key_id) values (true, '0000000a');
    insert into public.fv_newer_wins_marker (name, applied_at) values ('term_rating', now() - interval '1 day') on conflict do nothing;
    insert into public.fv_newer_wins_marker (name, applied_at) values ('course_settings', now() - interval '1 day') on conflict do nothing;
$$;

-- Rows of a shared table that name a teacher, added once both teachers exist.
-- public.fv_owner: teacher B may read the site-wide counts
-- (fv_owner_health), so teacher A's call must be refused. Skipped on a
-- database the owner-health migration has not reached yet.
create function rls_test.seed_after_teachers(p_owner uuid) returns void
language plpgsql
as $$
begin
    if to_regclass('public.fv_owner') is not null then
        execute 'insert into public.fv_owner (teacher_id) values ($1)' using p_owner;
    elsif to_regclass('fv_private.owner') is not null then
        execute 'insert into fv_private.owner (teacher_id) values ($1)' using p_owner;
    end if;
end;
$$;
