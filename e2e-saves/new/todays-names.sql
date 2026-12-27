-- For the save tests only (e2e-saves/README.md): the new database's marks under today's table names, so one test reads what
-- either database stored. Only the columns the tests read. Nothing here is part of FullVision.
create schema saves;
grant usage on schema saves to authenticated;
create function saves.copy_now(p_student uuid, p_work uuid) returns jsonb
language sql stable security definer set search_path = '' as $$ select fv.mark_copy(p_student, p_work) $$;

create view public.course as select id, name from fv.class where gone_at is null;
create view public.student as select id, first_name, last_name from fv.person;
create view public.enrollment as
  select id, class_id as course_id, person_id as student_id, position as roster_position, gone_at as withdrawn_at
    from fv.student;
create view public.assessment as
  select id, class_id as course_id, title, rubric_id, max_points, assigned as date_assigned, due as date_due, is_draft,
         'recording' = any (takes) as takes_recording
    from fv.assessment where gone_at is null;
create view public.criterion as select id, rubric_id, name from fv.criterion where gone_at is null;

create view public.score as
  select student_id as enrollment_id, assessment_id,
         max(points) filter (where part = 'score') as value,
         max(words) filter (where part = 'comment') as comment, max(words) filter (where part = 'note') as report_note,
         max(case status when 'missing' then 'NS' when 'excused' then 'EXC' when 'late' then 'LATE' end) as status
    from fv.mark_part where part in ('score', 'comment', 'note', 'status') group by 1, 2;
create view public.rubric_score as
  select student_id as enrollment_id, assessment_id, criterion_id, level + sign * 0.5 as value
    from fv.mark_part where part = 'level' and criterion_id is not null and level is not null;
create view public.score_audit as
  select student_id as enrollment_id, assessment_id, points as new_value from fv.mark_line where part = 'score';

create view public.grade_return as
  select r.student_id as enrollment_id, r.assessment_id, r.returned_at, r.taken_back_at, now.copy as working_copy,
         r.given is not null and now.copy is distinct from r.given as is_draft,
         case when now.copy is distinct from r.given then r.given end as returned_copy
    from fv.mark_return r, lateral (select saves.copy_now(r.student_id, r.assessment_id)) now(copy);

grant select on public.course, public.student, public.enrollment, public.assessment, public.criterion, public.score,
  public.rubric_score, public.score_audit, public.grade_return to authenticated;
