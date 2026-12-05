-- Read-only post-check, after the apply of migrations/2026120505_quiz_returned_copy.sql (2026-12-05). SELECTs only.
-- Every row says ok. Run it with public on the search path.
select 'fingerprint ' || v.sig as check,
       case when md5(pg_get_functiondef(to_regprocedure(v.sig))) = v.after_md5 then 'ok'
            else 'NOT AS EXPECTED: ' || coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') end as value
  from (values
    -- FINGERPRINTS-BEGIN postcheck
    ('public._grade_return_settle(uuid,uuid)', '8dc3dd05b65d552076d2707bfd062b2d'),
    ('public._grade_return_apply(uuid,uuid,jsonb,jsonb)', '89899f9dbc1569f7f1cc4216e252eb32'),
    ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
    ('public._grade_return_lock(uuid)', '530dca441198b1546a4ec4967cd83b9f'),
    ('public._grade_return_holds(uuid)', '51d6525109333424405e826bbc303b90'),
    ('public._grade_copy(uuid,uuid)', 'bdb136d271ad936d633d7029fae91642'),
    ('public._grade_copy_remap(jsonb,jsonb,jsonb,jsonb)', '0cc63b6bf2c7144b6ecc26309dc09530'),
    ('public.confirm_quiz(uuid,jsonb,uuid)', '89af92648ae27e06c17e44a5c43c4846'),
    ('public.note_quiz_answer(uuid,uuid,text,boolean,uuid)', '29aa242c09d10f1389fa6240dded8329'),
    ('student_submit.quiz_result(text,uuid,uuid,text)', '214618207d5f941083f2661864e69d22')
    -- FINGERPRINTS-END
  ) as v(sig, after_md5)
union all
select 'every grade with a confirmed try has it in its working copy',
       case when exists (select 1 from public.grade_return g
                           join public.quiz_attempt t on t.enrollment_id = g.enrollment_id and t.assessment_id = g.assessment_id
                                                     and t.marked is not null
                          where public._grade_copy(g.enrollment_id, g.assessment_id) ? 'quiz'
                            and g.working_copy is distinct from public._grade_copy(g.enrollment_id, g.assessment_id))
            then 'NOT AS EXPECTED' else 'ok' end;
