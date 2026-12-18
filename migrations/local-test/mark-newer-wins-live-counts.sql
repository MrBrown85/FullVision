-- Read-only, on gradebook-prod before ../2026121801_mark_newer_wins.sql. Counts only; no row of a teacher's is shown.
-- Expected: 0. A mark row dated in the future would refuse every change to it until its date passes (its time is its
-- row's until it is saved again).
select (select count(*) from public.score where updated_at > now() + interval '1 minute')
     + (select count(*) from public.rubric_score where updated_at > now() + interval '1 minute')
     + (select count(*) from public.tag_score where updated_at > now() + interval '1 minute')
     + (select count(*) from public.rubric_check_score where created_at > now() + interval '1 minute') as marks_dated_in_the_future;
