-- Read-only counts, before the apply for migrations/2026121601_newer_change_wins.sql (2026-12-16). Not yet run on
-- gradebook-prod. ONE select; it reads counts only, never a row's words. Each line says what the number means.
--   emptied self-assessments   rows with no level, text or goal. Expected 0: before the file a cleared one is deleted.
--                              After it, the read leaves such rows out.
--   goals with no words        goal rows whose body is empty. Any number: after the file their date is left out of
--                              list_course_goal_dates (a goal with no words has no "set on" date to show).
--   dated in the future        rows of the five tables whose updated_at is later than the server's clock. Expected 0:
--                              such a row would refuse every older-looking change until its date passes.
--   rows read by the new check term_rating rows: the check on field_changed reads the table once. A few thousand is
--                              an instant.
select 'emptied self-assessments' as what, count(*) as n
  from public.core_self_assessment where level is null and body is null and goal is null
union all
select 'goals with no words', count(*) from public.goal where btrim(body) = ''
union all
select 'dated in the future', (select count(*) from public.goal where updated_at > now())
                            + (select count(*) from public.reflection where updated_at > now())
                            + (select count(*) from public.core_self_assessment where updated_at > now())
                            + (select count(*) from public.report_config where updated_at > now())
                            + (select count(*) from public.term_rating where updated_at > now())
union all
select 'rows read by the new check', count(*) from public.term_rating;
