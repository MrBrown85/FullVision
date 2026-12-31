-- For the save tests only (e2e-saves/README.md): the new database's marks under today's table names, so one test reads what
-- either database stored. Only the columns the tests read. Nothing here is part of FullVision.
create schema saves;
grant usage on schema saves to authenticated;
create function saves.copy_now(p_student uuid, p_work uuid) returns jsonb
language sql stable security definer set search_path = '' as $$ select fv.mark_copy(p_student, p_work) $$;
grant execute on function saves.copy_now to authenticated;

create view public.course as select id, name, late_work from fv.class where gone_at is null;
create view public.report_config as select id as course_id, report_setup as config from fv.class where gone_at is null;
create view public.student as
  select id, first_name, last_name, preferred_name, pronouns, born as date_of_birth, school_number as student_number
    from fv.person;
create view public.enrollment as
  select id, class_id as course_id, person_id as student_id, position as roster_position, designations,
         gone_at as withdrawn_at
    from fv.student;
-- One written about two students is one for each: the same words in the same class are the same one here.
create view public.observation_student as
  select md5(class_id || words)::uuid as observation_id, student_id as enrollment_id from fv.observation where gone_at is null;
create view public.assessment as
  select id, class_id as course_id, title, rubric_id, max_points, assigned as date_assigned, due as date_due, is_draft,
         'recording' = any (takes) as takes_recording, category_id,
         jsonb_build_object('excludedStudents', to_jsonb(left_out)) as collab_config
    from fv.assessment where gone_at is null;
create view public.criterion as select id, rubric_id, name from fv.criterion where gone_at is null;
create view public.criterion_check as select id, criterion_id, label from fv.checkbox where gone_at is null;

create view public.score as
  select student_id as enrollment_id, assessment_id,
         max(points) filter (where part = 'score') as value,
         max(words) filter (where part = 'comment') as comment, max(words) filter (where part = 'note') as report_note,
         max(case status when 'missing' then 'NS' when 'excused' then 'EXC' when 'late' then 'LATE' end) as status
    from fv.mark_part where part in ('score', 'comment', 'note', 'status') group by 1, 2;
-- A mark is kept under the first of a row's copies, and stays when the row is taken off, to come back with Undo. These are
-- the marks on the rows and boxes the work's rubric has now, as the student's page reads them (fv.grade_rows).
create view public.rubric_score as
  select p.student_id as enrollment_id, p.assessment_id, r.id as criterion_id, p.level + p.sign * 0.5 as value,
         (select l.words from fv.mark_part l where l.part = 'line' and l.student_id = p.student_id
             and l.assessment_id = p.assessment_id and l.criterion_id = p.criterion_id) as comment
    from fv.mark_part p join fv.assessment a on a.id = p.assessment_id
    join fv.criterion r on r.rubric_id = a.rubric_id and r.gone_at is null and coalesce(r.copy_of, r.id) = p.criterion_id
   where p.part = 'level' and p.level is not null;
create view public.tag as select id, name as label from fv.competency where gone_at is null;
create view public.tag_score as
  select student_id as enrollment_id, assessment_id, competency_id as tag_id, level as value, sign as modifier
    from fv.mark_part where part = 'level' and level is not null and competency_id is not null;
create view public.rubric_check_score as
  select p.student_id as enrollment_id, p.assessment_id, b.id as check_id
    from fv.mark_part p join fv.assessment a on a.id = p.assessment_id
    join fv.checkbox b on b.gone_at is null and coalesce(b.copy_of, b.id) = p.checkbox_id
    join fv.criterion r on r.id = b.criterion_id and r.rubric_id = a.rubric_id and r.gone_at is null
   where p.part = 'tick' and p.is_on;
create view public.score_audit as
  select student_id as enrollment_id, assessment_id, points as new_value from fv.mark_line where part = 'score';

create view public.grade_return as
  select r.student_id as enrollment_id, r.assessment_id, r.returned_at, r.taken_back_at, now.copy as working_copy,
         r.given is not null and now.copy is distinct from r.given as is_draft,
         case when now.copy is distinct from r.given then r.given end as returned_copy,
         case when now.copy is distinct from r.given then r.note end as held_note
    from fv.mark_return r, lateral (select saves.copy_now(r.student_id, r.assessment_id)) now(copy);

create view public.term_rating as
  select student_id as enrollment_id, report as term, words as narrative_html, absences, lates, record as draft_meta,
         case when approved->>'words' = words then approved->>'at' end as approved_at,
         jsonb_strip_nulls(jsonb_build_object('completes', completes, 'ready', ready, 'others', others, 'part', part,
                                              'feedback', feedback, 'devices', devices)) as habits
    from fv.report where gone_at is null;
-- A copy keeps no setup of its own here: the parts are the ones its pages have.
create view public.report_issue as
  select copy_id as id, class_id as course_id,
         jsonb_build_object('one', jsonb_build_object('parts', jsonb_agg(distinct part[1]))) as form
    from fv.printed, regexp_matches(pages, 'data-part="([^"]+)"', 'g') part
   where copy_id is not null and gone_at is null group by 1, 2;

create view public.bulletin as
  select id, class_id as course_id, kind, words as body, link as link_url, link_title, is_pinned as pinned, pinned_until,
         assessment_id, reactions_on, posted_at
    from fv.bulletin where gone_at is null;
-- A file is there once every page of it is.
create view public.bulletin_file as
  select (f->'pages'->>0)::uuid as id, b.id as bulletin_id, f->>'name' as title,
         case when (select bool_and(p.arrived_at is not null) from jsonb_array_elements_text(f->'pages') page
                      left join fv.file p on p.id = page::uuid) then 'ready' else 'uploading' end as status
    from fv.bulletin b, jsonb_array_elements(b.files) f where b.gone_at is null;

create view public.student_card as select id, student_id as enrollment_id, stopped_at from fv.card;

grant select on public.course, public.student, public.enrollment, public.observation_student, public.assessment, public.criterion,
  public.criterion_check, public.score, public.rubric_score, public.tag, public.tag_score, public.rubric_check_score, public.score_audit, public.grade_return,
  public.report_config, public.term_rating, public.report_issue to authenticated;
