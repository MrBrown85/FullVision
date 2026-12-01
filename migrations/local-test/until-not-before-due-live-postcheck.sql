-- Read-only. After 2026120201_until_not_before_due.sql. Expected: every row ok.
select 'function as tested: ' || v.fn as what, md5(pg_get_functiondef(to_regprocedure(v.fn))) = v.md5 as ok
  from (values
            ('public._assessment_until_not_before_due()', '62d11ceebca8da8850f64deeaa26cb6c'),
            ('public._quiz_until_not_before_due()', 'b7b7bb3d7a6e6d666900f32caff933bc'),
            ('public._assessment_due_moves_quiz()', '955013e5aefe9c6928218ff81e9556d4')
  ) as v(fn, md5)
union all
select 'trigger ' || v.trg || ' runs this file''s function',
       exists (select 1 from pg_trigger t where t.tgrelid = v.tbl::regclass and t.tgname = v.trg
                  and t.tgfoid = to_regprocedure(v.fn) and t.tgenabled = 'O')
  from (values ('public.assessment', 'assessment_until_not_before_due', 'public._assessment_until_not_before_due()'),
               ('public.quiz', 'quiz_until_not_before_due', 'public._quiz_until_not_before_due()'),
               ('public.assessment', 'assessment_due_moves_quiz', 'public._assessment_due_moves_quiz()')) v(tbl, trg, fn)
union all
select 'no client role can call the three',
       not exists (select 1 from (values ('public._assessment_until_not_before_due()'), ('public._quiz_until_not_before_due()'),
                                         ('public._assessment_due_moves_quiz()')) v(sig), (values ('anon'), ('authenticated'), ('service_role')) r(role)
                    where has_function_privilege(r.role, to_regprocedure(v.sig), 'execute'))
union all
select 'no piece takes work Until a day before its due date',
       not exists (select 1 from public.assessment where after_due = 'until' and accept_until < due_date)
union all
select 'no quiz does',
       not exists (select 1 from public.quiz z join public.assessment a on a.id = z.assessment_id
                    where z.after_due = 'until' and z.accept_until < a.due_date);
