-- The student page's own door. Its server (supabase/functions/student-submit) signs in as fv_student_submit and may run
-- the functions in student_submit, and nothing else: no table, and none of a teacher's functions. Their names, what they
-- are given and what they answer are the page's and the iPhone app's, which are on phones already, so they stay as they
-- are. Each asks fv.visit first (functions/student-door.sql) whose page it is. The cards' server signs in as
-- fv_teacher_cards. Neither has a password here.
create schema student_submit;
revoke all on schema student_submit from public;
do $$
begin
    if not exists (select 1 from pg_roles where rolname = 'fv_student_submit') then
        create role fv_student_submit nologin noinherit;
    end if;
    if not exists (select 1 from pg_roles where rolname = 'fv_teacher_cards') then
        create role fv_teacher_cards nologin noinherit;
    end if;
end;
$$;
grant usage on schema student_submit to fv_student_submit, fv_teacher_cards;

-- Whose page this is, and which day it is there; or why it doesn't open.
create type fv.visit as (error text, session uuid, card uuid, class uuid, student uuid, today date);
