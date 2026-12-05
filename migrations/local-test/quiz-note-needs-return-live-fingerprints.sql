-- Read-only fingerprint check for migrations/2026120505_quiz_note_needs_return.sql (2026-12-05). Not yet run on
-- gradebook-prod. ONE select, catalog only. It returns ONLY the functions whose live definition differs from the one
-- the file was built and tested against: no rows means every one matches. Run it with public on the search path (as
-- Supabase's SQL editor does). 2026120503 must be applied first.
select v.sig, v.expected, coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') as live
  from (values
    ('public._grade_return_holds(uuid)', '51d6525109333424405e826bbc303b90'),
    ('public.note_quiz_answer(uuid,uuid,text,boolean,uuid)', '4fa22174eb40a48a0630e1b2f05f662a'),
    ('student_submit.quiz_result(text,uuid,uuid,text)', 'cc857da0800cce5904b570e291db03a4')
  ) as v(sig, expected)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') is distinct from v.expected
 order by v.sig collate "C";
