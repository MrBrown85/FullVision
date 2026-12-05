-- Read-only post-check, after the apply for migrations/2026120504_quiz_own_total_copy.sql (2026-12-05). SELECTs only.
-- Every row says ok. Run it with public on the search path.
select 'fingerprint ' || v.sig as check,
       case when md5(pg_get_functiondef(to_regprocedure(v.sig))) = v.after_md5 then 'ok'
            else 'NOT AS EXPECTED: ' || coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') end as value
  from (values
    ('public._grade_copy(uuid,uuid)', '77f76bb180db844fc54aaa93b3cfde2c'),
    ('public._grade_copy_in_use(jsonb,uuid)', '98aa8e4848203cde71dd22c9ecd48870'),
    ('public._grade_copy_remap(jsonb,jsonb,jsonb,jsonb)', 'bf620b383ca4d2137a7a079cf49cdf5e'),
    ('public.get_withdrawn_student_records(uuid)', 'f0fcd70ecf38d2fdfd8dae40c60cdabf')
  ) as v(sig, after_md5)
union all select 'only the service role and the teacher read what they read before',
       case when not has_function_privilege('anon', 'public._grade_copy(uuid,uuid)', 'execute')
             and not has_function_privilege('authenticated', 'public._grade_copy(uuid,uuid)', 'execute')
             and has_function_privilege('service_role', 'public._grade_copy(uuid,uuid)', 'execute')
             and has_function_privilege('authenticated', 'public.get_withdrawn_student_records(uuid)', 'execute')
             and not has_function_privilege('anon', 'public.get_withdrawn_student_records(uuid)', 'execute')
            then 'ok' else 'NOT AS EXPECTED' end;
