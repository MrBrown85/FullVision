-- Read-only fingerprint check for migrations/2026120503_quiz_notes_wait.sql (2026-12-05). Not yet run on
-- gradebook-prod.
-- ONE select, catalog only (pg_proc and pg_get_functiondef; no row of any table is read). It returns ONLY the
-- functions whose live definition differs from the one the file was built and tested against: no rows means
-- every one matches, byte for byte. Run it with public on the search path (as Supabase's SQL editor does): an
-- md5 of pg_get_functiondef depends on it. The expected values were read on a database rebuilt from the repo
-- with scripts/db-rebuild.mjs --check, which proves it equal to migrations/baseline/. G1's file
-- (2026120501) must be applied first: quiz_result is G1's.
select v.sig, v.expected, coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') as live
  from (values
    ('public._grade_return_holds(uuid)', '51d6525109333424405e826bbc303b90'),
    ('student_submit.quiz_result(text,uuid,uuid,text)', '4c24cd84522f1dcf9ddb3bfa1c599806')
  ) as v(sig, expected)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') is distinct from v.expected
 order by v.sig collate "C";
