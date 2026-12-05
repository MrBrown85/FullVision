-- Read-only fingerprint check for migrations/2026120505_quiz_returned_copy.sql (2026-12-05). One select, catalog
-- only. Returns only the functions whose live definition differs from the one the file was built against: no rows
-- means every one matches. Run it with public on the search path (as Supabase's SQL editor does).
select v.sig, v.expected, coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') as live
  from (values
    -- FINGERPRINTS-BEGIN live
    ('public._grade_return_settle(uuid,uuid)', '8dc3dd05b65d552076d2707bfd062b2d'),
    ('public._grade_return_apply(uuid,uuid,jsonb,jsonb)', '89899f9dbc1569f7f1cc4216e252eb32'),
    ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
    ('public._grade_return_lock(uuid)', '530dca441198b1546a4ec4967cd83b9f'),
    ('public._grade_return_holds(uuid)', '51d6525109333424405e826bbc303b90'),
    ('public._grade_copy_in_use(jsonb,uuid)', '98aa8e4848203cde71dd22c9ecd48870'),
    ('student_submit._returned_grade(uuid,uuid)', '21706ae9eec783107d9da24e52e1855a'),
    ('public._grade_copy(uuid,uuid)', '77f76bb180db844fc54aaa93b3cfde2c'),
    ('public._grade_copy_remap(jsonb,jsonb,jsonb,jsonb)', 'bf620b383ca4d2137a7a079cf49cdf5e'),
    ('public.confirm_quiz(uuid,jsonb,uuid)', 'f7eb9fca29dfd3780aa1eb63d39ba25e'),
    ('public.note_quiz_answer(uuid,uuid,text,boolean,uuid)', '4fa22174eb40a48a0630e1b2f05f662a'),
    ('public.save_quiz(uuid,jsonb,uuid)', 'b171e71680cf637a0a3631dea8af73e7'),
    ('student_submit.quiz_result(text,uuid,uuid,text)', 'cc857da0800cce5904b570e291db03a4')
    -- FINGERPRINTS-END
  ) as v(sig, expected)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') is distinct from v.expected
 order by v.sig collate "C";
