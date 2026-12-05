-- Read-only pre-check for migrations/2026120505_quiz_returned_copy.sql (2026-12-05). SELECTs only: what the file's
-- data step will do on live, as counts. Run it with public on the search path.
with q as (
    select g.is_draft, g.returned_at, g.returned_copy, t.marked_at,
           public._grade_return_holds(g.enrollment_id) as holds,
           exists (select 1 from public.quiz_review v where v.attempt_id = t.id and v.note is not null and not v.note_only_me
                      and v.updated_at > g.returned_at) as note_since
      from public.grade_return g
      join public.quiz_attempt t on t.enrollment_id = g.enrollment_id and t.assessment_id = g.assessment_id and t.marked is not null)
select 'count: grades with a confirmed try (each gets the quiz in its working copy)' as check_name, count(*)::text as value
  from q
union all
select 'count: returned, held for Return, confirmed again or a note written since (each becomes to return)', count(*)::text
  from q where q.holds and q.returned_at is not null and not q.is_draft and (q.marked_at > q.returned_at or q.note_since)
union all
select 'count: drafts held for Return whose returned copy gains the quiz', count(*)::text
  from q where q.holds and q.returned_at is not null and q.is_draft and q.returned_copy is not null and q.marked_at <= q.returned_at;
