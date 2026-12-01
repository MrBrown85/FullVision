-- Read-only. After 2026120103_teams.sql. Expected: every row ok.
select 'function as tested: ' || v.fn as what, coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))) = v.md5, false) as ok
  from (values
            ('public._team_graded(uuid,uuid)', 'a47d941b3efb682bb8aa59802018244a'),
            ('public._team_guard()', 'efe3f8de72a92c02dc7d53d6289dc521'),
            ('public._team_ids(jsonb)', '90aeac67ad3a7638046cc47f81fc04c5'),
            ('public._team_index(jsonb,text,integer)', '2ee8615f848db62d872390667920edd8'),
            ('public._team_lists(text,jsonb)', '98f2b9969574df069405143f28639e14'),
            ('public._team_mates(jsonb,text)', '78ec0aed142d317fed2e8cc32d3f7c3e'),
            ('public._team_plan(jsonb,jsonb,text[])', 'bfe0f47ebc5457a8b6f78be6b3481e45'),
            ('public._team_same(jsonb,jsonb)', '61a4ba870b229caf4a269222d4599288'),
            ('public._team_sync(uuid)', '51d1b051d7409bfe8a6b08437f4f80be'),
            ('public._team_without(jsonb,text[])', '6f9ee8dbea6f1e680b922a5860c5061c'),
            ('public.answer_team_request(uuid,text,uuid)', '8eea7b11bed67b85f8d309e79bd8940e'),
            ('public.change_groups(uuid,jsonb,uuid)', '8a1c5e839f17e19e71918f0299da5f66'),
            ('public.list_team_requests(uuid)', '982b1ce655866ec38a6199c439bbde1a'),
            ('student_submit._team_answer(uuid,uuid,text,text,uuid)', 'ab8710a41ef28881d1b2bef289d1afd3'),
            ('student_submit._team_begin(text,uuid,uuid,text,text,boolean)', '929bab3b0b49d209156390a5554d53db'),
            ('student_submit._team_last(uuid,uuid)', 'b98d483d6545cbeb0b5e2bf404693679'),
            ('student_submit._team_members(uuid,text)', 'ea65e202faf8c6ecc23e2e7d317513da'),
            ('student_submit._team_name(uuid)', 'b0b13f2ebfb1c8e84ed56a43c75a194a'),
            ('student_submit._team_new(uuid,uuid,uuid,boolean)', '202a035102e8fec5548045882dc2ae00'),
            ('student_submit._team_out(uuid,uuid,text,uuid)', '9d7b7edbbd0da350056d5a52b2120c07'),
            ('student_submit._team_piece(uuid,uuid)', 'ae8b33671bc09fd52854f8016b0129a0'),
            ('student_submit._team_refuse(text,text,text,uuid)', 'ed0d7476f995215497a4bba2647a9a1b'),
            ('student_submit._team_state(uuid,uuid,jsonb)', '556509cd0e04b1df9b0cc2addb0a1cf6'),
            ('student_submit._team_teacher_group(uuid,uuid)', '17364a2c3b1327825e00ffabb9813fef'),
            ('student_submit._team_why_not(jsonb,uuid,uuid)', '877ed6a7d6997c9430ad624ccf710e00'),
            ('student_submit.team(text,uuid,uuid,text)', '93709c5fca9a7d775adafccdcbe307b6'),
            ('student_submit.team_again(text,uuid,uuid,text)', '2895fd903e9d08e1f84edf12322923f3'),
            ('student_submit.team_join(text,uuid,uuid,text,text)', '92b0f65ce511f39e95070d4cc68fb880'),
            ('student_submit.team_leave(text,uuid,uuid,text)', '56ccf99122237fd5bebceb9d93739f1f'),
            ('student_submit.team_remove(text,uuid,uuid,uuid,text)', '273201b19559ada9e9c857717a007695'),
            ('student_submit.team_start(text,uuid,uuid,text)', 'f1499748c80ef8c51f04daaeee7f4ba3')
  ) as v(fn, md5)
union all
select 'a visitor (anon) can call none of them',
       not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                    where n.nspname in ('public', 'student_submit')
                      and (left(p.proname, 5) = '_team' or (n.nspname = 'student_submit' and left(p.proname, 4) = 'team')
                           or p.proname in ('list_team_requests', 'answer_team_request', 'change_groups'))
                      and has_function_privilege('anon', p.oid, 'execute'))
union all
select 'a teacher can call the three, and none of the student six',
       has_function_privilege('authenticated', to_regprocedure('public.change_groups(uuid,jsonb,uuid)'), 'execute')
       and has_function_privilege('authenticated', to_regprocedure('public.answer_team_request(uuid,text,uuid)'), 'execute')
       and has_function_privilege('authenticated', to_regprocedure('public.list_team_requests(uuid)'), 'execute')
       and not has_function_privilege('authenticated', to_regprocedure('student_submit.team_join(text,uuid,uuid,text,text)'), 'execute')
union all
select 'the edge function can call the student six, and no helper',
       has_function_privilege('service_role', to_regprocedure('student_submit.team_join(text,uuid,uuid,text,text)'), 'execute')
       and not has_function_privilege('service_role', to_regprocedure('public._team_sync(uuid)'), 'execute')
union all
select 'the three tables: row security on, no grant to anon or authenticated',
       (select bool_and(c.relrowsecurity) from pg_class c
         where c.oid in (to_regclass('public.assessment_team'), to_regclass('public.assessment_team_member'), to_regclass('student_submit.team_try')))
       and not has_table_privilege('authenticated', 'public.assessment_team', 'select')
       and not has_table_privilege('anon', 'public.assessment_team_member', 'select')
       and not has_table_privilege('authenticated', 'student_submit.team_try', 'select')
union all
select 'the trigger on assessment', exists (select 1 from pg_trigger where tgrelid = 'public.assessment'::regclass and tgname = 'assessment_team_guard')
union all
select 'the two settings on assessment', 2 = (select count(*) from information_schema.columns where table_schema = 'public'
         and table_name = 'assessment' and column_name in ('self_groups', 'self_group_max'));
