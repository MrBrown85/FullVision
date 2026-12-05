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
    ('public._grade_copy_in_use(jsonb,uuid)', '98aa8e4848203cde71dd22c9ecd48870'),
    ('student_submit._returned_grade(uuid,uuid)', '21706ae9eec783107d9da24e52e1855a'),
    ('public._grade_copy(uuid,uuid)', 'bdb136d271ad936d633d7029fae91642'),
    ('public._grade_copy_remap(jsonb,jsonb,jsonb,jsonb)', '0cc63b6bf2c7144b6ecc26309dc09530'),
    ('public.confirm_quiz(uuid,jsonb,uuid)', '33a12ff2fb7aedb0174eb78a951365ce'),
    ('public.note_quiz_answer(uuid,uuid,text,boolean,uuid)', '73b473a7f17623ea414865efb339c461'),
    ('public.save_quiz(uuid,jsonb,uuid)', '412d387d0faec274502ac7100ef9180e'),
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
