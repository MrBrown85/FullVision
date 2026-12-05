-- Read-only pre-check, before the apply for migrations/2026120503_quiz_notes_wait.sql (2026-12-05).
-- SELECTs only. It returns the rows that differ from what the file was written and tested against, and the count
-- rows (what the file meets; it changes none of them). Only count rows means ready. Run it with public on the
-- search path, as Supabase's SQL tools do.
with want(sig, md5) as (values
    ('public._grade_return_holds(uuid)', '51d6525109333424405e826bbc303b90'),
    ('student_submit.quiz_result(text,uuid,uuid,text)', '4c24cd84522f1dcf9ddb3bfa1c599806')
),
checks(check_name, value) as (
    select 'fingerprint ' || w.sig, coalesce(md5(pg_get_functiondef(to_regprocedure(w.sig))), 'absent')
      from want w
     where md5(pg_get_functiondef(to_regprocedure(w.sig))) is distinct from w.md5
    union all
    select 'public.quiz_review columns', coalesce(s, 'absent')
      from (select string_agg(attname || ' ' || format_type(atttypid, atttypmod) || case when attnotnull then ' not null' else '' end, ', ' order by attnum) as s
              from pg_attribute where attrelid = to_regclass('public.quiz_review') and attnum > 0 and not attisdropped) t
     where s is distinct from 'attempt_id uuid not null, question_id uuid not null, assessment_id uuid not null, reason text, points numeric, note text, note_only_me boolean not null, updated_at timestamp with time zone not null'
    union all
    select 'PostgreSQL major version', current_setting('server_version_num')
     where current_setting('server_version_num')::int / 10000 <> 17
    union all
    select 'the role running this does not own quiz_result', current_user::text
     where (select proowner from pg_proc where oid = to_regprocedure('student_submit.quiz_result(text,uuid,uuid,text)'))
           is distinct from (select oid from pg_roles where rolname = current_user)
    union all
    -- What the file meets. It changes none of these rows.
    select 'count: For the Student notes', (select count(*) from public.quiz_review where note is not null and not note_only_me)::text
    union all
    -- Notes that would wait for the next return: in a class that holds grades, written after the student's last return.
    select 'count: notes that would wait for the next return',
           (select count(*)
              from public.quiz_review v
              join public.quiz_attempt t on t.id = v.attempt_id
              join public.grade_return g on g.enrollment_id = t.enrollment_id and g.assessment_id = t.assessment_id
             where v.note is not null and not v.note_only_me
               and public._grade_return_holds(t.enrollment_id)
               and (g.returned_at is null or v.updated_at > g.returned_at))::text
)
select * from checks order by check_name collate "C", value collate "C";
