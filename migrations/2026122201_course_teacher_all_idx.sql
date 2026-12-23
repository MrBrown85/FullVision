-- 2026122201_course_teacher_all_idx.sql: an index that finds one teacher's classes, archived ones too.
--
-- == What was slow, and why this file ==
-- list_teacher_courses, asked each time FullVision opens, reads every class a teacher has, archived or not. The
-- only index on course.teacher_id (course_teacher_idx) leaves archived classes out, so PostgreSQL cannot use it
-- for that question and reads the whole table: every teacher's classes, to find one teacher's. The load test of
-- Dec 22 2026 found it (docs/database-rebuild.md, "The load test"): quick today, slower with each teacher who
-- joins. clear_data and import_json_restore ask the same way. Colin, Dec 22 2026: "Yes, add it"
-- (docs/decisions/2026-12-22-gradebook-marking-undo-and-look.md, point 20).
--
-- What it does to existing rows: nothing. An index holds no data of its own. course_teacher_idx stays: other
-- questions that leave archived classes out still use it.
--
-- The table is small (a few classes a teacher), so the index is built in the one transaction apply_migration uses,
-- in well under a second, with a lock timeout so it gives up at once if anything holds the table. Safe to run twice.
--
-- Rehearsed on the local copy with 1,000 teachers (migrations/local-test/sections/2026-12-22-course-teacher-all-idx.md).
-- There the class list's question, asked for each of 1,000 teachers, took 148 ms before and 15 ms after.
--
-- Pre-check on live, Dec 22 2026: 5,088 classes, 903 archived; indexes course_pkey, course_deleted_at_idx and
-- course_teacher_idx. Applied to live that day through apply_migration; after it the index is valid and the classes
-- are the same 5,088.
--
-- Undo: drop index if exists public.course_teacher_all_idx;

set local lock_timeout = '3s';

create index if not exists course_teacher_all_idx on public.course (teacher_id);
