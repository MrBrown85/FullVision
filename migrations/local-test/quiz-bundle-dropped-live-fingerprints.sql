-- Read-only fingerprint check for migrations/2026120507_quiz_bundle_dropped.sql (2026-12-05). Run on
-- gradebook-prod read-only on 2026-12-08: no rows.
-- ONE select, catalog only (pg_proc and pg_get_functiondef; no row of any table is read). It returns ONLY the
-- functions whose live definition differs from the one the file was built and tested against: no rows means
-- every one matches, byte for byte. Run it with public on the search path (as Supabase's SQL editor does): an
-- md5 of pg_get_functiondef depends on it. The expected values were read on a database rebuilt from the repo
-- with scripts/db-rebuild.mjs --check, which proves it equal to migrations/baseline/.
select v.sig, v.expected, coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') as live
  from (values
    -- FINGERPRINTS-BEGIN live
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
  ) as v(sig, expected)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') is distinct from v.expected
 order by v.sig collate "C";
