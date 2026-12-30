-- One student's report N goes by the student's id with its 15th character, always a 4, made a letter: a for report 1 to f for 6.
create or replace function fv_move.report_id(p_student uuid, p_report integer) returns uuid
language sql immutable set search_path = '' as $$
    select overlay(p_student::text placing chr(96 + p_report) from 15 for 1)::uuid
$$;

create or replace function fv_move.reports(p_class uuid) returns void
language sql set search_path = '' as $$
    insert into fv.report (id, class_id, student_id, report, words, approved, record, basis, deadline, completes, ready, others, part,
                           feedback, devices, absences, lates, piece_id, quotes, number)
    select fv_move.report_id(e.id, r.term), e.course_id, e.id, r.term, r.narrative_html,
           case when r.approved_at is not null then jsonb_build_object('at', r.approved_at, 'words', coalesce(r.narrative_html, '')) end,
           r.draft_meta, r.reporting_basis, r.ie_deadline, (r.habits->>'completes')::smallint, (r.habits->>'ready')::smallint,
           (r.habits->>'others')::smallint, (r.habits->>'part')::smallint, (r.habits->>'feedback')::smallint,
           (r.habits->>'devices')::smallint, r.absences, r.lates,
           (select a.id from public.term_rating_assessment x join fv.assessment a on a.id = x.assessment_id
             where x.term_rating_id = r.id order by a.position, a.id limit 1),
           (select array_agg(o.id order by o.id) from public.term_rating_observation x
              join fv_move.observed(p_class) o on o.observation = x.observation_id and o.student = e.id where x.term_rating_id = r.id), fv_move.turn(p_class)
      from public.term_rating r join public.enrollment e on e.id = r.enrollment_id where e.course_id = p_class
        on conflict do nothing;

    insert into fv.printed (id, class_id, student_id, report, copy_id, paper, sheets, hash, printed_at, pages, number)
    -- One printed on the new side is known by its copy, or by when it was printed.
    select coalesce((select p.id from fv.printed p where p.copy_id = i.id and p.student_id = s.enrollment_id),
                    fv_move.slot('printed', i.id::text, s.enrollment_id::text)), i.course_id, s.enrollment_id, i.term, i.id, i.paper, s.sheets,
           coalesce(nullif(s.hash, ''), md5(s.html)), i.issued_at, s.html, fv_move.turn(p_class)
      from public.report_issue i join public.report_issue_student s on s.issue_id = i.id where i.course_id = p_class
        on conflict do nothing;
    insert into fv.printed (id, class_id, student_id, assessment_id, hash, printed_at, number)
    select coalesce((select h.id from fv.printed h where (h.assessment_id, h.student_id, h.printed_at) = (a.id, p.enrollment_id, p.printed_at) limit 1),
                    fv_move.slot('printed', a.id::text, p.enrollment_id::text)), a.course_id, p.enrollment_id, a.id, p.content_hash, p.printed_at, fv_move.turn(p_class)
      from public.rubric_print p join public.assessment a on a.id = p.assessment_id where a.course_id = p_class
        on conflict do nothing;
$$;
