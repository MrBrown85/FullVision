-- Read-only. Before 2026120103_teams.sql: every existing function it calls, as it was tested against, and nothing of
-- its own there yet. Expected: no rows. A row names what differs: stop, nothing is applied.
select v.fn, coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') as live, v.md5 as tested
  from (values
            ('public.fv_owns_assessment(uuid)', '9f4c680c35f9f3ac32e8290824707673'),
            ('public.fv_owns_course(uuid)', 'e3afeca06043a6e907e6f4ae777c85da'),
            ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
            ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
            ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
            ('student_submit._send_session(text,uuid)', 'c39242f54850eeeada19945ac8123644'),
            ('student_submit._work_window(uuid)', '904f6388c7f2b65bfb9f093f343100e4'),
            ('student_submit._grading_started(uuid,uuid)', '059a3ce924808dc33421cee5912b0066')
  ) as v(fn, md5)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') <> v.md5
union all
select 'public.assessment_team', 'already there', 'absent' where to_regclass('public.assessment_team') is not null
union all
select 'student_submit.team_join', 'already there', 'absent'
 where to_regprocedure('student_submit.team_join(text,uuid,uuid,text,text)') is not null
union all
select 'assessment.self_groups', 'there, not as tested', 'absent, or text not null default no'
 where exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name = 'assessment' and column_name = 'self_groups'
                  and (data_type <> 'text' or is_nullable <> 'NO' or column_default is distinct from '''no''::text'));
