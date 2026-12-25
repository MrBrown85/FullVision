-- Before migrations/2026122403_quiet_quiz_check.sql: run on live, read only. The function it changes and the one it relies
-- on, as it was tested against, and the id the app checks with. No row back means go; a row back means don't apply it.
select v.fn, v.expected, coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') as found
  from (values
            ('public.list_quiz(uuid)', 'ea28e7fdf53f360eb2e7ca23ded1156d'),
            -- Relied on, not changed.
            ('fv_private.quiz_json(uuid)', 'dba6b553b4da4593c86be7f712101ea2')
  ) as v(fn, expected)
 where v.expected is distinct from coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent')
union all
select 'an assessment with the id the app checks with', 'none', count(*)::text
  from public.assessment where id = '00000000-0000-4000-8000-000000000000' having count(*) > 0;
