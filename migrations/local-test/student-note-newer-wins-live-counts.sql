-- Read-only counts, before the apply for migrations/2026121606_student_note_newer_wins.sql (2026-12-16). Not yet run
-- on gradebook-prod. ONE select; it reads counts only, never a note's words.
--   students with a note                    how many students the change reaches.
--   students with more than one note row    their rows are shown joined today; each becomes one row at its next save,
--                                           with the text the teacher then sees and saves. Any number.
--   note rows dated in the future           expected 0: such a row would refuse every change until its date passes.
select 'students with a note' as what, count(distinct enrollment_id) as n from public.note
union all
select 'students with more than one note row', count(*)
  from (select enrollment_id from public.note group by enrollment_id having count(*) > 1) x
union all
select 'note rows dated in the future', count(*) from public.note where created_at > now();
