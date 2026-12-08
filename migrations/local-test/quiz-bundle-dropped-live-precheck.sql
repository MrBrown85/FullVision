-- Read-only pre-check, before the apply for migrations/2026120507_quiz_bundle_dropped.sql (2026-12-05).
-- SELECTs only. It returns the rows that differ from what the file was written and tested against, and the count
-- rows (what the file meets; it changes none of them). Only count rows means ready. Run it with public on the
-- search path, as Supabase's SQL tools do.
with want(sig, md5) as (values
    -- FINGERPRINTS-BEGIN precheck
    ('public._assessment_draft_guard()', '5d9bedb5d58db88a59471b836ce6991c'),
    ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
    ('public._touch_course_sync_cursor(uuid,text)', 'b0b9eb6dbbe09e9edc5640cde262248d'),
    ('public._touch_course_sync_cursor_from_trigger()', '225aac90e5534c2826298d084e77991c'),
    ('public.get_class_bundle(uuid,bigint)', '9f9e33b40a8761d6573f8c785bf58831'),
    ('public.review_quiz_answer(uuid,uuid,text,numeric,uuid)', '2ce2ba55fc43a4d312e5023b589a195b'),
    ('public.save_quiz(uuid,jsonb,uuid)', '120f34d32d38203d2259d8df0078afe4'),
    ('public.set_quiz_question_for_everyone(uuid,text,uuid)', 'c40080474dd74123ff4d3247142ab784'),
    ('student_submit.page(text,uuid,text)', 'b7a634670f440fb67b6470a2c94f8154')
    -- FINGERPRINTS-END
),
checks(check_name, value) as (
    select 'fingerprint ' || w.sig, coalesce(md5(pg_get_functiondef(to_regprocedure(w.sig))), 'absent')
      from want w
     where md5(pg_get_functiondef(to_regprocedure(w.sig))) is distinct from w.md5
    union all
    select 'a trigger the file makes is already there', t.tgname::text
      from pg_trigger t
     where not t.tgisinternal
       and t.tgname in ('course_sync_cursor_quiz_question_gradebook', 'course_sync_cursor_quiz_question_gone_gradebook',
                        'course_sync_cursor_quiz_answer_gradebook', 'course_sync_cursor_quiz_review_gradebook',
                        'course_sync_cursor_quiz_review_added_gradebook', 'course_sync_cursor_quiz_review_gone_gradebook')
    union all
    select 'PostgreSQL major version', current_setting('server_version_num')
     where current_setting('server_version_num')::int / 10000 <> 17
    union all
    select 'the role running this does not own the six functions and the quiz tables', current_user::text
     where exists (select 1 from pg_proc p
                    where p.oid in (to_regprocedure('public.get_class_bundle(uuid,bigint)'),
                                    to_regprocedure('public.review_quiz_answer(uuid,uuid,text,numeric,uuid)'),
                                    to_regprocedure('student_submit.page(text,uuid,text)'),
                                    to_regprocedure('public.save_quiz(uuid,jsonb,uuid)'),
                                    to_regprocedure('public.set_quiz_question_for_everyone(uuid,text,uuid)'),
                                    to_regprocedure('public._assessment_draft_guard()'))
                      and p.proowner is distinct from (select oid from pg_roles where rolname = current_user))
        or exists (select 1 from pg_class c
                    where c.oid in (to_regclass('public.quiz_question'), to_regclass('public.quiz_answer'), to_regclass('public.quiz_review'))
                      and c.relowner is distinct from (select oid from pg_roles where rolname = current_user))
    union all
    -- No student path may take the class's lock: a student writes answers only on a try not sent, where given_points
    -- is always null, so the quiz_answer trigger never fires for one. A row here would break that.
    select 'answers with points given on a try not sent', count(*)::text
      from public.quiz_answer an join public.quiz_attempt t on t.id = an.attempt_id
     where t.sent_at is null and an.given_points is not null
    having count(*) > 0
    union all
    -- What the file meets. It changes none of these rows.
    select 'count: quiz questions dropped for everyone', (select count(*) from public.quiz_question
                                                            where for_everyone = 'dropped' and archived_at is null)::text
    union all
    select 'count: Text answers on a sent try still to assess', (
        select count(*) from public.quiz_answer an
          join public.quiz_attempt t on t.id = an.attempt_id and t.sent_at is not null
          join public.quiz_question q on q.id = an.question_id
          left join public.quiz_review v on v.attempt_id = an.attempt_id and v.question_id = an.question_id
         where q.kind = 'text' and q.archived_at is null and q.for_everyone is null
           and an.given_points is null and v.reason is null
           and not exists (select 1 from public.score sc where sc.enrollment_id = t.enrollment_id
                              and sc.assessment_id = t.assessment_id and sc.status in ('NS', 'EXC')))::text
)
select * from checks order by check_name collate "C", value collate "C";
