-- Read-only pre-check, before the apply for migrations/2026120505_quiz_note_needs_return.sql (2026-12-05).
-- SELECTs only. It returns the rows that differ from what the file was written and tested against, and the count
-- rows (what the file meets; it changes none of them). Only count rows means ready. Run it with public on the
-- search path, as Supabase's SQL tools do.
with want(sig, md5) as (values
    ('public._grade_return_holds(uuid)', '51d6525109333424405e826bbc303b90'),
    ('public.note_quiz_answer(uuid,uuid,text,boolean,uuid)', '4fa22174eb40a48a0630e1b2f05f662a'),
    ('student_submit.quiz_result(text,uuid,uuid,text)', 'cc857da0800cce5904b570e291db03a4')
),
checks(check_name, value) as (
    select 'fingerprint ' || w.sig, coalesce(md5(pg_get_functiondef(to_regprocedure(w.sig))), 'absent')
      from want w
     where md5(pg_get_functiondef(to_regprocedure(w.sig))) is distinct from w.md5
    union all
    select 'PostgreSQL major version', current_setting('server_version_num')
     where current_setting('server_version_num')::int / 10000 <> 17
    union all
    select 'the role running this does not own note_quiz_answer', current_user::text
     where (select proowner from pg_proc where oid = to_regprocedure('public.note_quiz_answer(uuid,uuid,text,boolean,uuid)'))
           is distinct from (select oid from pg_roles where rolname = current_user)
    union all
    select 'count: For the Student notes', (select count(*) from public.quiz_review where note is not null and not note_only_me)::text
    union all
    -- Returned grades in a class that holds grades with such a note: a change to the note would make each a draft.
    select 'count: returned grades with a For the Student note, in a class that holds grades',
           (select count(distinct (t.enrollment_id, t.assessment_id))
              from public.quiz_review v
              join public.quiz_attempt t on t.id = v.attempt_id
              join public.grade_return g on g.enrollment_id = t.enrollment_id and g.assessment_id = t.assessment_id
             where v.note is not null and not v.note_only_me
               and not g.is_draft and g.returned_at is not null
               and public._grade_return_holds(t.enrollment_id))::text
)
select * from checks order by check_name collate "C", value collate "C";
