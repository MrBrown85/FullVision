-- Read-only fingerprint check for migrations/2026120504_quiz_own_total_copy.sql (2026-12-05). Not yet run on
-- gradebook-prod by this file; the values were read from it with SELECT on 2026-12-05 and match the baseline.
-- ONE select, catalog only. Returns ONLY the functions whose live definition differs from the one the file was built
-- against: no rows means every one matches. Run it with public on the search path (as Supabase's SQL editor does).
select v.sig, v.expected, coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') as live
  from (values
    ('public._grade_copy(uuid,uuid)', 'd6ae115df5d072e442a2a2a686e694f2'),
    ('public._grade_copy_in_use(jsonb,uuid)', 'befe9f034ce927b2abdf8c8825c402bd'),
    ('public._grade_copy_remap(jsonb,jsonb,jsonb,jsonb)', '9c161107ce8c9b37c7f7b785f8359d2d'),
    ('public.get_withdrawn_student_records(uuid)', 'c0938a84a84fbff35e983a2138f69414')
  ) as v(sig, expected)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') is distinct from v.expected
 order by v.sig collate "C";
