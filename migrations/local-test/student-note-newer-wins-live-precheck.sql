-- Read-only pre-check, before the apply for migrations/2026121606_student_note_newer_wins.sql (2026-12-16). Not yet
-- run on gradebook-prod.
-- SELECTs only, catalog only: no row of any table is read. It returns the rows that differ from what the file was
-- written and tested against: no rows means ready. (The fingerprints are student-note-newer-wins-live-fingerprints.sql;
-- the row counts are student-note-newer-wins-live-counts.sql.)
-- Run it as the role that will apply the file, with public on the search path, as Supabase's SQL tools do.
with checks(check_name, value) as (
    select 'PostgreSQL major version', current_setting('server_version_num')
     where current_setting('server_version_num')::int / 10000 <> 17
    union all
    select 'already there: a function named set_student_note in public', count(*)::text
      from pg_proc where proname = 'set_student_note' and pronamespace = 'public'::regnamespace
    having count(*) > 0
    union all
    select 'already there: public.note_state', 'yes'
     where to_regclass('public.note_state') is not null
    union all
    select 'the role running this does not own the table note', current_user::text
     where (select relowner from pg_class where oid = to_regclass('public.note')) is distinct from (select oid from pg_roles where rolname = current_user)
    union all
    select 'note no longer has the columns the function writes (enrollment_id, body, created_at)', count(*)::text
      from pg_attribute
     where attrelid = to_regclass('public.note') and not attisdropped and attname in ('enrollment_id', 'body', 'created_at')
    having count(*) <> 3
    union all
    select 'note no longer moves the class''s version (trigger course_sync_cursor_note_student_records)', 'missing'
     where not exists (select 1 from pg_trigger where tgrelid = to_regclass('public.note') and not tgisinternal
                          and tgname = 'course_sync_cursor_note_student_records')
)
select * from checks order by check_name collate "C", value collate "C";
