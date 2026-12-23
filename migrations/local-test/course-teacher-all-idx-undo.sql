-- Undo of ../2026122201_course_teacher_all_idx.sql: the index goes, and the class list reads the whole table again.
-- No row is changed. Safe to run twice.
begin;
set local lock_timeout = '3s';

drop index if exists public.course_teacher_all_idx;

commit;
