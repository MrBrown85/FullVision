-- A made-up class with something in every column that moves, on today's tables. rls_test.seed (tests/db/seed.sql) makes one
-- through today's own functions; this puts right what that one keeps in a shape the app never writes, and fills the rest.
create function rls_test.fill(p jsonb) returns void
language plpgsql set search_path = 'public' as $$
declare
    c uuid := p->>'course';  me uuid := p->>'teacher';
    e1 uuid := p->>'enrollment';  e2 uuid := p->>'enrollment2';
    tg uuid := p->>'tag';  sec uuid := p->>'section';  crit uuid := p->>'criterion';  chk uuid := p->>'criterion_check';
    a_pts uuid := p->>'assessment';  a_lvl uuid := p->>'assessment_prof';  a_rub uuid := p->>'assessment_rubric';
    a_read uuid := p->>'assessment_dibels';  sub uuid := p->>'submission';  own_page uuid := p->>'submission_file';
    q1 uuid := p->>'quiz_question';  try1 uuid := p->>'quiz_attempt';  obs uuid := p->>'observation';  bl uuid := p->>'bulletin';
    gone_rubric uuid := p->>'rubric_deleted';  card uuid := p->>'student_card';  issue uuid := p->>'report_issue';
    a_done uuid := gen_random_uuid();  a_whole uuid := gen_random_uuid();  a_gone uuid := gen_random_uuid();
    a_own uuid := gen_random_uuid();  own_rubric uuid := gen_random_uuid();  own_row uuid := gen_random_uuid();
    tg2 uuid := gen_random_uuid();  gone_row uuid;  essay uuid;  q2 uuid := gen_random_uuid();  q3 uuid := gen_random_uuid();
    try2 uuid := gen_random_uuid();  sub3 uuid := gen_random_uuid();  own_part uuid;  half uuid := gen_random_uuid();  form uuid := p->>'questionnaire';
    ride uuid := gen_random_uuid();  team uuid;  hex text := repeat('ab', 32);  t0 timestamptz := timestamptz '2026-10-05 17:00:00.123456+00';
begin
    set local session_replication_role = replica;
    insert into fv_newer_wins_marker (name, applied_at) values ('marks', timestamptz '2026-11-20 00:00+00') on conflict do nothing;

    update teacher set display_name = 'Made Up' where id = me;
    update course set grade_level = '9', description = 'What it is', color = '#123456', late_work_policy = 'Late is fine', block = '1-2',
        decay_weight = 0.65, recent_score_limit = 5, level_order = 'asc', grading_scale = '{"A": 86}', category_weights = '{"written": 2}',
        round_percent = true, calc_method = 'decayingAvg', curriculum_tags = array['SCI9', 'BIO'], folders_count_as_one = false,
        courses_count_equally = true, student_page_enabled = true, return_grades = 'on_return', cards_work_until = '2027-06-30', send_work = true,
        keep_photos_until = 'end_of_term', reflect_on_feedback = true, show_my_learning = true, reporting_terms = jsonb_build_array(
            jsonb_build_object('ordinal', 1, 'label', 'Term One', 'starts_on', '2026-09-08', 'ends_on', '2026-12-04'),
            jsonb_build_object('ordinal', 2, 'label', 'Term Two', 'starts_on', '2026-12-07', 'ends_on', '2027-03-12')) where id = c;
    insert into report_config (course_id, preset, blocks_config) values (c, 'custom', '{"front": [{"id": "grade"}]}')
        on conflict (course_id) do update set blocks_config = excluded.blocks_config, preset = excluded.preset;
    update category set calc_mode = 'percent' where course_id = c;
    update subject set color = '#0a0b0c', display_order = 3 where course_id = c;
    update competency_group set counts_as_one = false where course_id = c;
    update tag set i_can_statements = array['I can one', 'I can two'], source_text = 'As the Ministry says', bank_id = 'sci9-q1' where id = tg;
    insert into tag (id, section_id, label, code, display_order) values (tg2, sec, 'A second one', 'Q2', 1);

    update rubric set overall_comments = '["Good start"]' where id = (select rubric_id from criterion where id = crit);
    update criterion set comments = '[{"level": 3, "text": "Clear"}]', weight = 2, grade_individually = true, level_1_descriptor = 'Starting',
        level_4_value = 10, level_3_value = 8 where id = crit;
    insert into rubric (id, course_id, name, style, scale) values (own_rubric, c, 'Own levels', 'single_point',
        '[{"k": 1, "name": "Not Yet", "level": 1, "mod": 0}, {"k": 2, "name": "Beyond", "level": 4, "mod": 1}]');
    insert into criterion (id, rubric_id, name, level_5_descriptor, level_6_descriptor, display_order) values (own_row, own_rubric, 'Own row', 'Fifth', 'Sixth', 4);

    update student set preferred_name = 'Addie', pronouns = 'they/them' where id = (p->>'student')::uuid;
    update enrollment set designations = array['H', 'ELL'], is_flagged = true, show_overall_grade = false, page_paused_at = (t0 + interval '1 minutes'), roster_position = 7 where id = e1;
    update enrollment set withdrawn_at = (t0 + interval '2 minutes') where id = e2;
    insert into scan_label (enrollment_id, code, retired_at) values (e2, '23456789ABCD', (t0 + interval '3 minutes'));
    update student_card set printed_at = (t0 + interval '4 minutes'), last_opened_at = (t0 + interval '5 minutes'), wrong_tries = 2, wrong_times = array[(t0 + interval '6 minutes')], locked_at = (t0 + interval '7 minutes') where id = card;
    update student_submit.device_session set token_hash = md5(token_hash) || md5(id::text) where id = (p->>'device_session')::uuid;

    update assessment set description = 'Do this', date_assigned = '2026-10-01', due_date = '2026-10-09', evidence_type = 'written', weight = 2,
        students_see_factored = true, core_competency_ids = array['CT', 'COM'], after_due = 'until', accept_until = '2026-10-20',
        group_work = 'group', students_send = 'photos_files', takes_recording = true, takes_link = true, recording_minutes = 5,
        recording_minutes_per = 'each', self_groups = 'ok', self_group_max = 4, collab_mode = 'groups', students_see_markup = false,
        collab_config = jsonb_build_object('groups', jsonb_build_array(jsonb_build_array(e1, e2)), 'groupCount', 1, 'excludedStudents',
            jsonb_build_array(e2), 'eachStudent', jsonb_build_array(tg), 'gradedSeparately', jsonb_build_array(e2),
            'apart', jsonb_build_object(e1, jsonb_build_array(tg))) where id = a_lvl;
    insert into assessment (id, course_id, title, score_mode, date_assigned, created_at, is_draft) values
        (a_done, c, 'Finished or not', 'complete', '2026-10-02', (t0 + interval '8 minutes'), true), (a_whole, c, 'A level on the whole', 'proficiency', null, (t0 + interval '9 minutes'), false);
    insert into assessment (id, course_id, title, score_mode, rubric_id, collab_mode, collab_config) values
        (a_own, c, 'On its own levels', 'proficiency', own_rubric, 'pairs', jsonb_build_object('pairs', jsonb_build_array(jsonb_build_array(e1, e2)),
            'apart', jsonb_build_object(e2, jsonb_build_array(own_row))));
    insert into assessment (id, course_id, title, deleted_at) values (a_gone, c, 'Deleted lately', (t0 + interval '10 minutes'));

    -- Marks: a status, a sign, every kind of comment, and one cleared since.
    insert into score (enrollment_id, assessment_id, course_id, value, modifier, status, comment, updated_at) values
        (e1, a_done, c, 1, 0, 'LATE', null, (t0 + interval '11 minutes')), (e2, a_done, c, 0, 0, null, 'Not yet', (t0 + interval '12 minutes')), (e1, a_whole, c, 3, 1, null, null, (t0 + interval '13 minutes')),
        (e2, a_pts, c, 7, 0, 'NS', null, (t0 + interval '14 minutes')), (e1, a_gone, c, 2, -1, 'EXC', null, (t0 + interval '15 minutes'));
    update assessment set max_points = 1 where id = a_done;
    update score set out_of = 12, updated_at = (t0 + interval '16 minutes') where enrollment_id = e1 and assessment_id = a_pts;
    update tag_score set modifier = -1, updated_at = (t0 + interval '17 minutes') where enrollment_id = e1;
    insert into tag_score (enrollment_id, assessment_id, course_id, tag_id, value, comment, updated_at) values (e2, a_lvl, c, tg2, null, 'Only words', (t0 + interval '18 minutes'));
    update rubric_score set modifier = 1, beyond = 'Went further', own_comment = 'For me', updated_at = (t0 + interval '19 minutes') where enrollment_id = e1;
    insert into rubric_score (enrollment_id, assessment_id, course_id, criterion_id, value, modifier, updated_at) values (e1, a_own, c, own_row, 4, 1, (t0 + interval '20 minutes'));
    insert into dibels_score (enrollment_id, assessment_id, course_id, period, orf_wrc, maze_correct) values (e2, a_read, c, 'moy', 60, null), (e2, a_read, c, 'eoy', null, 4);
    select id into gone_row from criterion where rubric_id = gone_rubric;
    select assessment_id into essay from rubric_deleted_mark where rubric_id = gone_rubric;
    insert into criterion_check (id, criterion_id, level, label) values (half, gone_row, 2, 'A box');
    update rubric_deleted_mark set
        levels = (select jsonb_agg(to_jsonb(r)) from jsonb_populate_record(null::rubric_score, jsonb_build_object('id', gen_random_uuid(), 'enrollment_id', e1,
                    'assessment_id', essay, 'criterion_id', gone_row, 'value', 2, 'modifier', 0, 'comment', 'Kept with it', 'updated_at', (t0 + interval '21 minutes'), 'course_id', c)) r),
        ticks = (select jsonb_agg(to_jsonb(r)) from jsonb_populate_record(null::rubric_check_score, jsonb_build_object('enrollment_id', e1,
                    'assessment_id', essay, 'check_id', half, 'created_at', (t0 + interval '22 minutes'), 'course_id', c)) r) where rubric_id = gone_rubric;
    delete from mark_change where enrollment_id in (e1, e2);
    insert into mark_change (enrollment_id, assessment_id, part, changed_at) values
        (e1, a_pts, 'value', timestamptz '2026-12-01 10:00+00'), (e1, a_lvl, 'tag:' || tg, timestamptz '2026-12-02 10:00+00'),
        (e2, a_whole, 'value', timestamptz '2026-12-03 10:00+00'), (e2, a_whole, 'all', timestamptz '2026-12-03 10:00+00'),
        (e2, a_rub, 'crit:' || crit, timestamptz '2026-12-04 10:00+00'), (e2, a_rub, 'marks', timestamptz '2026-12-04 10:00+00'),
        (e2, a_rub, 'check:' || chk, timestamptz '2026-12-05 10:00+00');

    -- The quiz: a question taken out, a level given, points changed, a second try reopened, and what Confirm wrote.
    update quiz set shuffle_choices = false, tries = 2, counts = 'latest', shows = 'right', add_total = true, after_due = 'until',
        accept_until = '2026-11-01', corrections = 'half', fixes_closed_at = (t0 + interval '23 minutes') where assessment_id = a_pts;
    insert into quiz_question (id, assessment_id, position, kind, prompt, choices, multiple, points, for_everyone, body, version, archived_at) values
        (q2, a_pts, 2, 'choice', 'Pick', '[{"id": "a", "text": "One"}, {"id": "b", "text": "Two"}]', true, 3, 'dropped', '{"unit": "cm"}', 2, null),
        (q3, a_pts, null, 'number', 'How many', null, false, 1, null, '{}', 1, (t0 + interval '24 minutes'));
    insert into quiz_key (question_id, answer, tolerance, why, accepted, rules) values (q2, '["a"]', null, 'It is one', '[["a"]]', '{"spelling": true}'), (q3, '4', 0.5, null, null, null);
    update quiz_attempt set question_order = question_order || '{"seed": "x"}', changed_at_send = jsonb_build_array(q1), versions_shown = jsonb_build_object(q1, 1),
        marked = jsonb_build_object('earned', 2, 'possible', 5, 'questions', jsonb_build_object(q1, jsonb_build_object('earned', 2, 'result', 'level', 'level', 3))), marked_at = (t0 + interval '25 minutes')
        where id = try1;
    insert into quiz_attempt (id, assessment_id, enrollment_id, try, reopened_at) values (try2, a_pts, e1, 2, (t0 + interval '26 minutes'));
    update quiz_answer set given_level = 3, version = 1 where attempt_id = try1;
    insert into quiz_answer (attempt_id, question_id, assessment_id, answer, given_points) values (try1, q2, a_pts, '["b"]', 1.5);
    insert into quiz_answer (attempt_id, question_id, assessment_id, answer, note) values (try1, q3, a_pts, '5', 'An old note');
    insert into quiz_review (attempt_id, question_id, assessment_id, reason, points, note, note_only_me) values (try1, q2, a_pts, 'changed', 2.5, 'Mine alone', true);
    update quiz_written_mark set target = 'points', mark = '{"score": 9, "mod": 0, "outOf": 12, "sugg": 8, "suggOutOf": 12}' where assessment_id = a_pts;
    insert into quiz_written_mark (assessment_id, enrollment_id, target, mark, changed_at) values (a_pts, e1, tg::text, '{"score": 3, "mod": 1}', (t0 + interval '27 minutes'));

    -- Work handed in: a page turned, a link, writing, a recording of two parts that share a sound, a reply asked for, one replaced.
    update submission set followed_plan = 'partly', is_late = true, request_id = gen_random_uuid() where id = sub;
    update submission_file set rotation = 90, sha256 = hex where id = own_page;
    delete from markup_kept where course_id = c;
    update markup set working = '{"v": 1, "marks": [{"id": "m1", "type": "note", "x": 0.5, "y": 0.25, "text": "Look here", "color": "red"}, {"type": "tick", "x": 0.1, "y": 0.1}]}',
        given = '{"v": 1, "marks": [{"id": "m1", "type": "note", "x": 0.5, "y": 0.25, "text": "As it was"}, {"id": "m2", "type": "pen", "points": [[0.1, 0.2], [0.3, 0.4]], "width": 0.01}]}',
        given_rev = 1, given_at = (t0 + interval '28 minutes'), working_rev = 2 where file_id = own_page;
    update writing_comments set given = working, given_rev = 1, given_at = (t0 + interval '29 minutes') where submission_id = sub;
    select id into own_part from recording_part where course_id = c;
    update recording_part set peaks = '[1, 2]', keep = '[[0, 600]]', sha256 = hex, path = c || '/' || a_lvl || '/' || e1 || '/' || id where id = own_part;
    half := gen_random_uuid();
    insert into recording_part (id, course_id, assessment_id, enrollment_id, position, name, ms, keep, speakers, mime, declared_bytes, bytes, status, path, request_id, ready_at, file_id, removed_at)
        values (half, c, a_lvl, e1, 2, 'Second half', 1000, '[[600, 1000]]', array[e1, e2], 'audio/webm', 100, 100, 'ready', c || '/' || a_lvl || '/' || e1 || '/' || own_part, gen_random_uuid(), (t0 + interval '30 minutes'), own_part, (t0 + interval '31 minutes'));
    update submission_recording set ms = 1000, is_late = true, transcript = '{"lang": "en", "lines": [{"at": 0, "part": "p", "text": "We said"}]}',
        parts = (select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'by', r.enrollment_id, 'speakers', to_jsonb(r.speakers), 'ms', r.ms, 'keep', r.keep,
                                                     'mime', r.mime, 'bytes', r.bytes) order by r.position) from recording_part r where r.course_id = c) where submission_id = sub;
    update recording_comments set comments = jsonb_build_array(jsonb_build_object('id', 'a', 'at', 5, 'crit', null, 'text', 'Good voice'),
        jsonb_build_object('id', 'mk-1', 'at', 700, 'crit', crit, 'text', '')) where submission_id = sub;
    update recording_take set device_hash = hex where course_id = c;
    insert into submission (id, course_id, assessment_id, enrollment_id, version, state, intent, sent_by, on_paper, sent_at)
        values (sub3, c, a_rub, e2, 1, 'sent', 'new', 'teacher', true, (t0 + interval '32 minutes'));
    update revision_request set revise_by = '2026-10-30', criterion_ids = array[crit], first_grade = _grade_copy(e1, a_lvl), first_returned_at = (t0 + interval '33 minutes')
        where course_id = c;
    update assessment_resource set page_count = null, bytes = null where kind = 'link' and course_id = c;
    update assessment_resource set status = 'ready', bytes = 1000, original_status = 'ready', original_started_at = (t0 + interval '34 minutes') where id = (p->>'handout')::uuid;

    -- Returned, returned and changed since, and taken back.
    delete from grade_return where enrollment_id in (e1, e2);
    insert into grade_return (enrollment_id, assessment_id, is_draft, returned_at, returned_copy, previous_copy, updated_at, seen_at, working_copy, held_note, held_note_at, return_changed_at) values
        (e1, a_pts, false, (t0 + interval '35 minutes'), null, null, null, (t0 + interval '36 minutes'), _grade_copy(e1, a_pts), null, null, (t0 + interval '37 minutes')),
        (e1, a_lvl, true, (t0 + interval '38 minutes'), jsonb_build_object('v', 1, 'value', null, 'modifier', 0, 'comment', 'What went home', 'tags', jsonb_build_object(tg, '{"value": 2, "modifier": 0, "comment": null}'::jsonb),
             'criteria', '{}'::jsonb, 'checks', '[]'::jsonb), jsonb_build_object('v', 1, 'value', null, 'comment', 'Before that', 'tags', '{}'::jsonb), (t0 + interval '39 minutes'), null, _grade_copy(e1, a_lvl), 'The note it went with', (t0 + interval '38 minutes'), (t0 + interval '41 minutes')),
        (e1, a_rub, false, (t0 + interval '42 minutes'), null, null, null, null, _grade_copy(e1, a_rub), null, null, (t0 + interval '43 minutes'));
    insert into grade_return (enrollment_id, assessment_id, is_draft, previous_copy, taken_back_at, return_changed_at, working_copy) values
        (e2, a_pts, true, '{"v": 1, "value": 6, "modifier": 0, "comment": null, "tags": {}, "criteria": {}, "checks": []}', (t0 + interval '44 minutes'), (t0 + interval '45 minutes'), _grade_copy(e2, a_pts));

    -- Today keeps one for every mark.
    insert into grade_return (enrollment_id, assessment_id, is_draft, returned_at, working_copy)
        select e.id, a.id, false, timestamptz '2026-12-10 09:00+00', _grade_copy(e.id, a.id) from enrollment e join assessment a on a.course_id = e.course_id
         where e.course_id = c and a.score_mode <> 'dibels' and _grade_copy(e.id, a.id) is not null on conflict do nothing;

    -- Notes: an observation of two students with a tag of the teacher's own, and the rest.
    update observation set dims = array['engagement'], context_type = 'small-group', created_at = timestamptz '2026-10-06 03:00+00' where id = obs;
    insert into observation_student values (obs, e2);
    update observation_template set default_context_type = 'whole', default_dims = array['collab'] where teacher_id = me;
    insert into section_override (enrollment_id, section_id, level) values (e2, sec, 2);
    update no_school_day set moves = jsonb_build_array(jsonb_build_object('aid', a_pts, 'from', '{"a": 20000, "d": 20805, "late": "until", "until": 20805}'::jsonb,
        'to', '{"a": 20000, "d": 20808, "late": "until", "until": 20808}'::jsonb)) where course_id = c;
    update questionnaire set theme = 'Who I am', report_period = 1, template_id = 'about-9', opens_on = '2026-09-08', closes_on = '2026-09-20', is_on = true, myed_comment = 'They told us' where id = form;
    insert into questionnaire (id, course_id, kind, title, parent_id) values (ride, c, 'goal_checkin', 'Check In', form);
    update question set options = '{"max": 3}', core_ids = array['CT'], repeated_key = 'goal', teacher_only = true, prompt_translations = '{"fr": "Quoi"}' where questionnaire_id = form;
    insert into question (questionnaire_id, kind, prompt, archived, display_order) values (form, 'scale4', 'Taken out', true, 2);
    insert into answer (response_id, question_id, value_num, value_json) select r.id, q.id, 3, '["a"]' from response r join question q on q.questionnaire_id = r.questionnaire_id
        where r.questionnaire_id = form and q.archived;
    update feedback_reflection set makes_sense = 'not_sure', plan = 'Read it again', plan_at = (t0 + interval '46 minutes'), went_well = 'The start', answer = 'Look at page 2', answered_at = (t0 + interval '47 minutes'),
        answer_seen_at = (t0 + interval '48 minutes'), sense_now = 'yes', sense_now_at = (t0 + interval '49 minutes'), follow_up = 'And after that?', follow_up_answer = 'Then the next', follow_up_answered_at = (t0 + interval '50 minutes'), follow_up_answer_seen_at = (t0 + interval '51 minutes')
        where course_id = c;

    update bulletin set kind = 'reminder', link_url = 'https://example.test/page', link_title = 'A page', pinned = true, pinned_until = '2027-01-10', assessment_id = a_pts,
        reactions_on = true, edited_at = (t0 + interval '52 minutes'), shown_again_at = (t0 + interval '53 minutes') where id = bl;
    update bulletin_file set status = 'ready', bytes = 2000 where bulletin_id = bl;

    -- Reports. What no class has today is taken out: a move stops at it (fv_move.stops).
    delete from term_rating_strength; delete from term_rating_growth_area; delete from term_rating_dimension;
    update term_rating set approved_at = (t0 + interval '54 minutes'), reporting_basis = 'ie', ie_deadline = '2027-01-31', draft_meta = '{"v": 1, "from": "me"}',
        habits = '{"completes": 4, "ready": 3, "others": 2, "part": 1, "feedback": 5, "devices": 4}' where enrollment_id = e1;
    insert into bank_review (course_id, term_key, status, done, changed_at) values (c, 'term-2', 'done', true, (t0 + interval '55 minutes'));
    insert into teacher_preference (teacher_id, active_course_id, dashboard_prefs) values (me, c, jsonb_build_object('dashboardStudents', 'grid',
        'closedModules', jsonb_build_object(c, jsonb_build_array(p->>'module')),
        'view', jsonb_build_object('gb-roster-sort-' || c, 'firstName', 'gb-sidebar-vis', 'false', 'gb_nameWidth', 240, 'grades-print-options-' || c, '{"names": true}')))
        on conflict (teacher_id) do update set dashboard_prefs = excluded.dashboard_prefs, active_course_id = excluded.active_course_id;
    update comment_template set slots = '["name", "pronoun"]', condition = '{"level": 3}', uses = 4 where teacher_id = me;
    set local session_replication_role = origin;
end;
$$;

-- As if every file had been copied, each the size and hash its row says.
create function rls_test.store(p_class uuid) returns void
language sql as $$
    insert into fv_move.stored (bucket, path, bytes, sha256)
    select bucket, path, 100, coalesce(sha256, encode(sha256(convert_to(path, 'utf8')), 'hex')) from fv_move.to_copy(p_class) on conflict do nothing
$$;
