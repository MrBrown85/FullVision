-- Read-only. Before 2026120107_nightly_jobs_commit.sql: both procedures as live had them when it was written.
-- Expected: no rows. A row names what differs: stop, nothing is applied.
select v.fn, coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') as live, v.md5 as tested
  from (values
            ('public.photo_lifecycle_nightly()', '9d10506d4bfe6b73f412f59b497a6ee1'),
            ('public.grade_return_repair_nightly()', '6ebe0d37da619948d6a069fd5fbb1175')
  ) as v(fn, md5)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') <> v.md5;
