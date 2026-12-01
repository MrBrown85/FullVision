-- Read-only. Before 2026120105_writing_marks.sql: public._writing_runs as it was tested against.
-- Expected: no rows. A row names what differs: stop, nothing is applied.
select v.fn, coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') as live, v.md5 as tested
  from (values
            ('public._writing_runs(jsonb)', '04fc22dfbf4abd15a9cd0fb4d0ff2d2d'),
            ('public._writing_plain(jsonb)', 'a3879b9da077187277c9b3a882f6ebab')
  ) as v(fn, md5)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') <> v.md5;
