-- Read-only pre-check, before the apply for migrations/2026120702_quiz_added_items.sql (2026-12-07).
-- SELECTs only. It returns the rows that differ from what the file was written and tested against, and the count
-- rows (what the file meets). Only count rows means ready. Run it with public on the search path, as Supabase's SQL
-- tools do: an md5 of pg_get_functiondef depends on it.
with want(sig, md5) as (values
    -- The two functions the file changes, as live has them (md5 of pg_get_functiondef), and the three that call
    -- _quiz_questions or make the order it reads, which the file relies on and leaves alone.
    -- FINGERPRINTS-BEGIN precheck
    ('student_submit._quiz_questions(uuid,jsonb)', 'c2695cc7d4f7a6f3f595388fdb36eaa0'),
    ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', '54ac030fb8bc5a774f70d5a29a6387c3'),
    ('student_submit._quiz_new_order(uuid)', '8303f7bac78e3026473a56e7e9de7929'),
    ('student_submit.quiz(text,uuid,uuid,text,boolean)', '0746b4af4f1cadd75b86cc20f49931d3'),
    ('student_submit.quiz_result(text,uuid,uuid,text)', '214618207d5f941083f2661864e69d22')
    -- FINGERPRINTS-END
),
checks(check_name, value) as (
    select 'fingerprint ' || w.sig, coalesce(md5(pg_get_functiondef(to_regprocedure(w.sig))), 'absent')
      from want w
     where md5(pg_get_functiondef(to_regprocedure(w.sig))) is distinct from w.md5
    union all
    select 'PostgreSQL major version', current_setting('server_version_num')
     where current_setting('server_version_num')::int / 10000 <> 17
    union all
    select 'database encoding', pg_encoding_to_char(encoding) from pg_database
     where datname = current_database() and pg_encoding_to_char(encoding) <> 'UTF8'
    union all
    select 'the role running this does not own _quiz_questions and quiz_save', current_user::text
     where exists (select 1 from pg_proc p
                    where p.oid in (to_regprocedure('student_submit._quiz_questions(uuid,jsonb)'),
                                    to_regprocedure('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)'))
                      and p.proowner is distinct from (select oid from pg_roles where rolname = current_user))
    union all
    -- What the file meets.
    select 'count: open tries with a matching or ordering question whose order leaves out an item (shown in a new order once)',
           (select count(distinct t.id) from public.quiz_attempt t
              join public.quiz_question x on x.assessment_id = t.assessment_id and x.archived_at is null and x.kind in ('match', 'order')
             where t.sent_at is null
               and exists (select 1 from jsonb_array_elements(x.choices) e
                            where not coalesce(t.question_order->'choices'->(x.id::text) ? (e->>'id'), false)))::text
    union all
    select 'count: Text answers with a no-break space at an end (kept as they are until saved again)',
           (select count(*) from public.quiz_answer a join public.quiz_question x on x.id = a.question_id
             where x.kind = 'text' and jsonb_typeof(a.answer) = 'string'
               and btrim(a.answer #>> '{}', chr(9) || chr(10) || chr(11) || chr(12) || chr(13) || chr(32) || chr(160) || chr(8239))
                   <> a.answer #>> '{}')::text
)
select * from checks order by check_name collate "C", value collate "C";
