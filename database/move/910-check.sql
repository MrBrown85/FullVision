-- The check after a move, on any class, a real one too: nothing in today's rows is missing from the new ones, but for what is
-- named in fv_move.left_behind with why. It knows nothing of how the move works, only where each of today's rows belongs.
create table if not exists fv_move.source (
    table_name text primary key,
    is_in      text not null   -- which of its rows are the class's: $1 is the class, $2 its teacher
);
delete from fv_move.source;
insert into fv_move.source (table_name, is_in)
select t, 't.course_id = $1' from unnest(array['assessment', 'assessment_resource', 'assessment_team', 'assessment_team_member', 'bank_review',
    'bulletin', 'bulletin_file', 'category', 'competency_group', 'course_opened', 'course_sync_cursor', 'custom_tag', 'enrollment',
    'feedback_reflection', 'grade_return_repair_log', 'grade_return_take_back', 'markup', 'markup_kept', 'mark_audit', 'module', 'no_school_day',
    'observation', 'photo_check_log', 'photo_keep_check', 'questionnaire', 'quiz_picture', 'quiz_write_later', 'recording_part', 'recording_take',
    'report_config', 'report_issue', 'rubric', 'score_audit', 'subject', 'submission_file_removal',
    'submission_link', 'submission_original', 'submission_recording', 'writing_draft']) t
union all select t, 't.enrollment_id in (select id from public.enrollment where course_id = $1)' from unnest(array['attendance', 'bank_offer',
    'core_self_assessment', 'dibels_score', 'goal', 'grade_return', 'mark_change', 'note', 'note_state', 'reflection', 'rubric_check_score',
    'rubric_print', 'rubric_score', 'scan_label', 'score', 'section_override', 'student_card', 'tag_score', 'term_rating']) t
union all select t, 't.assessment_id in (select id from public.assessment where course_id = $1)' from unnest(array['assessment_tag', 'quiz',
    'quiz_answer', 'quiz_attempt', 'quiz_fix', 'quiz_passage', 'quiz_question', 'quiz_review', 'quiz_written_mark']) t
union all select t, 't.submission_id in (select id from public.submission where course_id = $1)' from unnest(array['recording_comments',
    'recording_transcript', 'submission_writing', 'writing_comments']) t
union all select t, 't.bulletin_id in (select id from public.bulletin where course_id = $1)' from unnest(array['bulletin_reaction',
    'bulletin_reminder', 'bulletin_seen']) t
union all select t, 't.observation_id in (select id from public.observation where course_id = $1)' from unnest(array['observation_custom_tag',
    'observation_student', 'observation_tag']) t
union all select t, 't.rubric_id in (select id from public.rubric where course_id = $1)' from unnest(array['criterion', 'rubric_deleted_mark', 'rubric_tag']) t
union all select t, 't.criterion_id in (select c.id from public.criterion c join public.rubric r on r.id = c.rubric_id where r.course_id = $1)'
    from unnest(array['criterion_check', 'criterion_tag']) t
union all select t, 't.term_rating_id in (select r.id from public.term_rating r join public.enrollment e on e.id = r.enrollment_id where e.course_id = $1)'
    from unnest(array['term_rating_assessment', 'term_rating_audit', 'term_rating_dimension', 'term_rating_growth_area', 'term_rating_observation', 'term_rating_strength']) t
union all select t, 't.questionnaire_id in (select id from public.questionnaire where course_id = $1)' from unnest(array['question', 'response']) t
union all select t, 't.teacher_id = $2' from unnest(array['comment_template', 'competency_descriptor', 'fv_idempotency', 'fv_owner', 'observation_template',
    'push_subscription', 'report_template', 'support_report', 'teacher_preference']) t
union all values ('submission', 't.course_id = $1 and t.state = ''sent'''),
    ('submission_file', 't.submission_id in (select id from public.submission where course_id = $1 and state = ''sent'')'), ('answer', 't.response_id in (select r.id from public.response r join public.questionnaire q on q.id = r.questionnaire_id where q.course_id = $1)'),
    ('course', 't.id = $1'), ('teacher', 't.id = $2'), ('student', 't.id in (select student_id from public.enrollment where course_id = $1)'),
    ('guardian', 't.student_id in (select student_id from public.enrollment where course_id = $1)'),
    ('quiz_key', 't.question_id in (select q.id from public.quiz_question q join public.assessment a on a.id = q.assessment_id where a.course_id = $1)'),
    ('report_issue_student', 't.issue_id in (select id from public.report_issue where course_id = $1)'),
    ('tag', 't.section_id in (select id from public.section where course_id = $1)'),
    -- A cancelled request asks for nothing.
    ('revision_request', 't.course_id = $1 and t.state <> ''cancelled'''), ('section', 't.course_id = $1 and exists (select 1 from public.tag g where g.section_id = t.id)'), ('fv_newer_wins_marker', 'false'), ('questionnaire_template', 'false');

create table if not exists fv_move.left_behind (
    table_name  text not null,
    column_name text not null,   -- '*': all of it
    why         text not null,
    primary key (table_name, column_name)
);

delete from fv_move.left_behind;
insert into fv_move.left_behind (table_name, column_name, why)
select split_part(x, '.', 1), split_part(x, '.', 2), g.why from (values
    ('a teacher sees it on no screen of the new app, by a decision: no student or family email is kept (2026-12-23), and daily attendance, a report''s '
        || 'saved setups and the old ratings are shown nowhere',
     array['guardian.*', 'student.email', 'attendance.*', 'report_template.*', 'report_config.preset', 'term_rating.work_habits_rating',
           'term_rating.participation_rating', 'term_rating.social_traits', 'report_issue.term_label', 'report_issue.form', 'teacher.email', 'teacher_preference.card_widget_config']),
    ('a record of changes, which no screen shows',
     array['mark_audit.*', 'score_audit.*', 'term_rating_audit.*', 'grade_return_take_back.*', 'grade_return_repair_log.*', 'photo_check_log.*',
           'photo_keep_check.*', 'support_report.*']),
    ('how today''s app keeps its saves in order; the new one has its own way',
     array['fv_idempotency.*', 'bulletin.idempotency_key', 'course_sync_cursor.*', 'course_opened.*', 'fv_owner.*', 'push_subscription.*', 'submission_file_removal.*',
           'course.categories_version_xact', 'course.categories_version', 'course.setting_changed', 'course.updated_at', 'course.display_order',
           'bank_offer.items_changed_at', 'bank_offer.updated_at', 'bank_review.changed_at', 'core_self_assessment.changed_at', 'goal.changed_at',
           'reflection.changed_at', 'no_school_day.changed_at', 'note.created_at', 'note_state.changed_at', 'rubric.deleted_changed_at',
           'assessment.deleted_changed_at', 'quiz_answer.saved_at', 'recording_part.status', 'revision_request.closed_at', 'revision_request.grade_mark',
           'submission_writing.plain', 'markup.given_at', 'term_rating.field_changed', 'rubric.created_at', 'submission_file.link_dies_at', 'submission_writing.chars', 'bulletin_file.bytes',
           'report_config.changed_at', 'recording_take.sizes']),
    ('its place in a list, numbered afresh in the same order',
     array['section.display_order', 'tag.display_order', 'question.display_order', 'criterion.display_order',
           'criterion_check.display_order', 'enrollment.roster_position', 'quiz_question.position', 'observation_template.display_order']),
    ('kept as yes or no, as a day, or in a later time of the same mark',
     array['enrollment.page_paused_at', 'quiz.fixes_closed_at', 'quiz_attempt.reopened_at', 'scan_label.retired_at', 'quiz_written_mark.changed_at',
           'assessment_resource.original_started_at', 'revision_request.first_returned_at', 'tag_score.updated_at', 'score.updated_at', 'rubric_score.updated_at']),
    ('when today''s app made or last saved a row, which no screen shows and no grade uses: what is shown has its own time, and moves',
     array['assessment.updated_at', 'assessment_resource.created_at', 'assessment_resource.updated_at', 'bulletin.created_at', 'bulletin.updated_at',
           'bulletin_file.created_at', 'bulletin_reaction.updated_at', 'category.created_at', 'category.updated_at', 'comment_template.updated_at',
           'competency_descriptor.updated_at', 'competency_group.created_at', 'competency_group.updated_at', 'criterion.created_at',
           'criterion.updated_at', 'criterion_check.created_at', 'criterion_check.updated_at', 'custom_tag.created_at', 'enrollment.updated_at',
           'markup.created_at', 'markup.working_at', 'module.created_at', 'module.updated_at', 'observation.updated_at', 'observation_template.created_at',
           'observation_template.updated_at', 'question.created_at', 'question.updated_at', 'questionnaire.updated_at', 'quiz.created_at', 'quiz.updated_at',
           'quiz_attempt.created_at', 'quiz_question.created_at', 'quiz_question.updated_at', 'quiz_picture.created_at', 'quiz_picture.updated_at',
           'report_config.updated_at', 'rubric.updated_at', 'scan_label.created_at', 'score.scored_at', 'section.created_at', 'section.updated_at',
           'student.updated_at', 'subject.created_at', 'subject.updated_at', 'submission.created_at', 'submission.updated_at', 'submission_file.created_at',
           'submission_file.declared_bytes', 'submission_file.declared_thumb_bytes', 'tag.created_at', 'tag.updated_at', 'term_rating.created_at',
           'term_rating.updated_at', 'writing_draft.created_at']),
    ('an id nothing goes by any more: the thing is found by what it is about',
     array['answer.id', 'bulletin_file.id', 'core_self_assessment.id', 'custom_tag.id', 'observation_custom_tag.custom_tag_id', 'dibels_score.id', 'goal.id',
           'goal.section_id', 'note.id', 'reflection.id', 'reflection.section_id', 'revision_request.id', 'rubric_score.id', 'score.id', 'section.id',
           'section_override.id', 'section_override.section_id', 'tag.section_id', 'tag_score.id', 'term_rating.id', 'term_rating_assessment.term_rating_id',
           'term_rating_observation.term_rating_id', 'markup.working', 'markup.given', 'writing_comments.working', 'writing_comments.given', 'recording_comments.comments',
           'rubric_deleted_mark.levels']),
    ('kept in another word or shape, which the comparison of screens checks',
     array['assessment.collab_mode', 'assessment.score_mode', 'assessment_resource.kind', 'assessment.students_send', 'assessment_team.state', 'bank_offer.term_key', 'bank_review.term_key',
           'core_self_assessment.term_key', 'dibels_score.period', 'feedback_reflection.makes_sense', 'feedback_reflection.sense_now', 'mark_change.part',
           'no_school_day.moves', 'quiz_written_mark.target', 'revision_request.state', 'score.status', 'submission.intent', 'submission.sent_by',
           'submission_file.added_by', 'submission.state', 'teacher_preference.dashboard_prefs', 'recording_part.path', 'submission_file.path',
           'submission_file.thumb_path', 'submission_original.path'])) g (why, those) cross join lateral unnest(g.those) x;

-- The values in some JSON: words, numbers, ids and times. With its keys, for the new rows, where answers go by question.
create or replace function fv_move.values_in(p jsonb, p_with_keys boolean) returns setof text
language sql immutable set search_path = '' as $$
    select case jsonb_typeof(v) when 'number' then trim_scale((v #>> '{}')::numeric)::text else btrim(v #>> '{}') end
      from jsonb_path_query(p, 'strict $.**') v where jsonb_typeof(v) in ('string', 'number') and btrim(v #>> '{}') <> ''
    union all
    select k #>> '{}' from jsonb_path_query(p, 'strict $.** ? (@.type() == "object").keyvalue().key') k where p_with_keys
$$;

-- Everything the new tables hold for a class. is_copy: found only in a mark's history or in what a student was given of it.
create or replace function fv_move.new_values(p_class uuid) returns table (value text, is_copy boolean)
language plpgsql stable set search_path = '' as $$
declare
    _t record;
begin
    for _t in select c.oid::regclass as name from pg_class c join pg_namespace n on n.oid = c.relnamespace
               where n.nspname = 'fv' and c.relkind = 'r' and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'class_id') loop
        return query execute format('select distinct v, %L::boolean from (select to_jsonb(t) as r from %s t where t.class_id in ($1, (select teacher_id from fv.class_adult
            where class_id = $1 and role = ''owner''))) x cross join lateral fv_move.values_in(x.r, true) v', _t.name in ('fv.mark_line'::regclass, 'fv.mark_return'::regclass), _t.name) using p_class;
    end loop;
    return query select fv_move.values_in(to_jsonb(p), false), false from fv.person p where exists (select 1 from fv.student s where s.person_id = p.id and s.class_id = p_class);
    return query select fv_move.values_in(to_jsonb(d), false), false from fv.student_session d
                  where exists (select 1 from fv.student_session_place p join fv.student s on s.id = p.student_id where p.session_id = d.id and s.class_id = p_class);
    return query select fv_move.values_in(to_jsonb(t), false), false from fv.teacher t join fv.class_adult a on a.teacher_id = t.id where a.class_id = p_class;
end;
$$;

-- What of today's rows is not in the new ones. None is what a move must come to.
create or replace function fv_move.missing(p_class uuid) returns table (table_name text, column_name text, rows bigint, example text)
language plpgsql set search_path = '' as $$
declare
    _teacher uuid := (select teacher_id from public.course where id = p_class);
    _t record;
begin
    drop table if exists pg_temp.new_value;
    create temp table new_value as select v.value, bool_and(v.is_copy) as is_copy from fv_move.new_values(p_class) v group by 1;
    create unique index on pg_temp.new_value (md5(value));
    for _t in select c.relname as name, s.is_in from pg_class c left join fv_move.source s on s.table_name = c.relname
               where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' order by 1 loop
        if _t.is_in is null then
            table_name := _t.name; column_name := '*'; rows := null; example := 'a table nobody has looked at'; return next; continue;
        end if;
        return query execute format($q$
            select %1$L::text, e.key, count(*), min(v) from public.%1$I t cross join lateral jsonb_each(to_jsonb(t)) e
             cross join lateral fv_move.values_in(e.value, false) v
             where (%2$s) and not exists (select 1 from fv_move.left_behind b where b.table_name = %1$L and b.column_name in ('*', e.key))
               and not exists (select 1 from pg_temp.new_value n where md5(n.value) = md5(v)
                                  and not (n.is_copy and %1$L in ('score', 'tag_score', 'rubric_score'))) group by e.key $q$, _t.name, _t.is_in) using p_class, _teacher;
    end loop;
    -- A status is kept in another word, so it is looked for by what it means: an Excused that came as Late changes a grade.
    return query select 'score', 'status', count(*), min(s.status) from public.score s join public.enrollment e on e.id = s.enrollment_id
        left join fv.mark_part p on p.student_id = s.enrollment_id and p.assessment_id = s.assessment_id and p.part = 'status'
        where e.course_id = p_class and s.status is not null
          and p.status is distinct from case s.status when 'NS' then 'missing' when 'EXC' then 'excused' when 'LATE' then 'late' end
       having count(*) > 0;
end;
$$;
