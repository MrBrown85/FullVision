-- Read-only pre-check, before the apply for migrations/2026120805_quiz_types_finish.sql (2026-12-08).
-- SELECTs only. It returns the rows that differ from what the file was written and tested against, and the count
-- rows (what the file meets). Only the count rows means ready. Run it with public on the search path, as Supabase's
-- SQL tools do: an md5 of pg_get_functiondef depends on it.
with want(sig, md5) as (values
    -- The four functions the file replaces or patches, as live has them (md5 of pg_get_functiondef), then those it
    -- calls or leaves alone: the class's version and lock, the Save that writes keys, and the student's two routes
    -- that read _quiz_questions.
    -- FINGERPRINTS-BEGIN precheck
    ('student_submit._quiz_questions(uuid,jsonb)', '45b77116ae56a65b8686021536d40c17'),
    ('student_submit._quiz_new_order(uuid)', '8303f7bac78e3026473a56e7e9de7929'),
    ('public.get_class_bundle(uuid,bigint)', 'd4a7746139c21204ada79f487decb663'),
    ('public.set_quiz_accepted(uuid,jsonb,boolean,uuid)', 'a8480533e9755f21fcfd3c099206d16f'),
    ('public._touch_course_sync_cursor(uuid,text)', 'b0b9eb6dbbe09e9edc5640cde262248d'),
    ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
    ('public._grade_return_lock(uuid)', '530dca441198b1546a4ec4967cd83b9f'),
    ('public.save_quiz(uuid,jsonb,uuid)', '7451c53dc2ab32a435431866e8b27353'),
    ('student_submit.quiz(text,uuid,uuid,text,boolean)', '606955fa0f0010656eabbd8eb187c4c6'),
    ('student_submit.quiz_result(text,uuid,uuid,text)', '0032aafee443fb255a08226dbe256fbe')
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
    select 'database encoding', pg_encoding_to_char(d.encoding)::text
      from pg_database d where d.datname = current_database() and pg_encoding_to_char(d.encoding) <> 'UTF8'
    union all
    select 'collation pg_c_utf8 missing', '0'
     where not exists (select 1 from pg_collation where collname = 'pg_c_utf8' and collprovider = 'b')
    union all
    select 'the role running this does not own what the file patches, quiz_key or fv_private', current_user::text
     where exists (select 1 from pg_proc p
                    where p.oid in (to_regprocedure('student_submit._quiz_questions(uuid,jsonb)'),
                                    to_regprocedure('student_submit._quiz_new_order(uuid)'),
                                    to_regprocedure('public.get_class_bundle(uuid,bigint)'),
                                    to_regprocedure('public.set_quiz_accepted(uuid,jsonb,boolean,uuid)'))
                      and p.proowner is distinct from (select oid from pg_roles where rolname = current_user))
        or (select relowner from pg_class where oid = to_regclass('public.quiz_key'))
           is distinct from (select oid from pg_roles where rolname = current_user)
        or (select nspowner from pg_namespace where nspname = 'fv_private')
           is distinct from (select oid from pg_roles where rolname = current_user)
    union all
    select 'already there: ' || p.proname, p.oid::regprocedure::text
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'fv_private' and p.proname in ('quiz_unit_hidden', 'quiz_spelled', 'quiz_short_waits', 'quiz_on_paper',
                                                      'quiz_number_unit', 'quiz_number_read', 'quiz_number_waits', 'quiz_key_touch')
    union all
    select 'a trigger on quiz_key', t.tgname::text
      from pg_trigger t where t.tgrelid = to_regclass('public.quiz_key') and not t.tgisinternal
    union all
    select 'already there: the trigger on a question''s body', t.tgname::text
      from pg_trigger t where t.tgname = 'course_sync_cursor_quiz_question_body_gradebook'
    union all
    -- What the file meets. Unit Required: questions whose students would no longer see the unit.
    select 'count: Number With a Unit questions with Unit Required',
           (select count(*) from public.quiz_question q join public.quiz_key k on k.question_id = q.id
             where q.kind = 'number' and q.body ? 'unit' and k.rules->'unit_required' = 'true'::jsonb)::text
    union all
    -- Short Answer: sent answers with no points given and no override, which the bundle may now name as waiting.
    select 'count: sent Short Answer answers with no points given and no override',
           (select count(*) from public.quiz_answer an
              join public.quiz_attempt t on t.id = an.attempt_id and t.sent_at is not null
              join public.quiz_question q on q.id = an.question_id and q.kind = 'short'
              left join public.quiz_review v on v.attempt_id = t.id and v.question_id = q.id
             where an.given_points is null and v.reason is null)::text
    union all
    -- A capital sigma in a Short Answer's key or answer, under Ignore Capitals: the one case the bundle cannot be sure
    -- of, where it names the student.
    select 'count: Short Answer keys or answers with a capital sigma under Ignore Capitals',
           (select count(*) from public.quiz_question q join public.quiz_key k on k.question_id = q.id
             where q.kind = 'short' and k.rules->'ignore_caps' = 'true'::jsonb
               and (strpos(coalesce(k.answer::text, '') || coalesce(k.accepted::text, ''), chr(931)) > 0
                    or exists (select 1 from public.quiz_answer an where an.question_id = q.id
                                  and strpos(an.answer::text, chr(931)) > 0)))::text
    union all
    -- Number With a Unit: sent answers the bundle may now name as waiting (Unit Required, Missing Unit To Assess).
    select 'count: sent Number With a Unit answers on Unit Required, Missing Unit To Assess questions',
           (select count(*) from public.quiz_answer an
              join public.quiz_attempt t on t.id = an.attempt_id and t.sent_at is not null
              join public.quiz_question q on q.id = an.question_id and q.kind = 'number'
              join public.quiz_key k on k.question_id = q.id
             where k.rules->'unit_required' = 'true'::jsonb and k.rules->'missing_unit' = '"assess"'::jsonb)::text
    union all
    -- Ordering: questions whose new tries never start in the right order (and, added whole to a try, are not shown in it).
    select 'count: Ordering questions', (select count(*) from public.quiz_question q where q.kind = 'order')::text
    union all
    -- Passages: tries whose server list changes (a question under a passage the try's order does not name, or the
    -- order names a passage's questions apart). The student's page already shows them so.
    select 'count: passages', (select count(*) from public.quiz_passage)::text
    union all
    select 'count: tries whose listed order moves a passage question',
           (select count(*) from public.quiz_attempt t
             where exists (select 1 from public.quiz_question q
                            where q.assessment_id = t.assessment_id and q.archived_at is null and q.passage_id is not null
                              and not (t.question_order->'questions') ? q.id::text)
                or exists (select 1
                             from jsonb_array_elements_text(t.question_order->'questions') with ordinality o(id, n)
                             join public.quiz_question q on q.id::text = o.id collate "C" and q.archived_at is null
                            where q.passage_id is not null
                            group by q.passage_id
                           having max(o.n) - min(o.n) + 1 <> count(*)))::text
)
select * from checks order by check_name collate "C", value collate "C";
