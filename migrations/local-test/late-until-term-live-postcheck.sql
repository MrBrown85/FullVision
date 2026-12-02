-- Read-only. After 2026120204_late_until_end_of_term.sql, on live. Expected: every row ok. (The md5 list is built
-- from the migration's own by late_until_term.py fingerprints.)
select 'function as tested: ' || v.fn as what, coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))) = v.md5, false) as ok
  from (values
            -- FINGERPRINTS-BEGIN postcheck
            ('public._term_last_day(jsonb,date)', '34b133733b06360dbb295ecb19a8ae9d'),
            ('public.set_assessment_student_work(uuid,jsonb,uuid)', '5e0739e369e11059098be427ece2eaba'),
            ('public.save_quiz(uuid,jsonb,uuid)', 'b171e71680cf637a0a3631dea8af73e7'),
            ('student_submit._work_window(uuid)', '6925d6c8507b6db538f977460df9793a'),
            ('student_submit._quiz_window(uuid,uuid)', '10572e581a47d50642bad04d30cc1717'),
            ('public._fv_date(text)', '0dcf865b5254cf0f9535df0fac1cb8a4')
            -- FINGERPRINTS-END
  ) as v(fn, md5)
union all
select 'no client role can call public._term_last_day',
       not exists (select 1 from (values ('anon'), ('authenticated'), ('service_role')) r(role)
                    where has_function_privilege(r.role, to_regprocedure('public._term_last_day(jsonb,date)'), 'execute'))
union all
select 'the two windows still run for no client role but through the student routes (postgres only)',
       not exists (select 1 from (values ('student_submit._work_window(uuid)'), ('student_submit._quiz_window(uuid,uuid)')) f(fn),
                                 (values ('anon'), ('authenticated'), ('service_role')) r(role)
                    where has_function_privilege(r.role, to_regprocedure(f.fn), 'execute'))
union all
select 'a signed-in teacher can still call set_assessment_student_work and save_quiz; a visitor cannot',
       has_function_privilege('authenticated', to_regprocedure('public.set_assessment_student_work(uuid,jsonb,uuid)'), 'execute')
       and has_function_privilege('authenticated', to_regprocedure('public.save_quiz(uuid,jsonb,uuid)'), 'execute')
       and not has_function_privilege('anon', to_regprocedure('public.set_assessment_student_work(uuid,jsonb,uuid)'), 'execute')
       and not has_function_privilege('anon', to_regprocedure('public.save_quiz(uuid,jsonb,uuid)'), 'execute')
union all
select 'a piece may be keep, until, stop or term',
       coalesce((select pg_get_constraintdef(c.oid) from pg_constraint c
                  where c.conrelid = 'public.assessment'::regclass and c.conname = 'assessment_after_due_check' and c.convalidated)
                = 'CHECK ((after_due = ANY (ARRAY[''keep''::text, ''until''::text, ''stop''::text, ''term''::text])))', false)
union all
select 'a quiz may be keep, stop, until or term',
       coalesce((select pg_get_constraintdef(c.oid) from pg_constraint c
                  where c.conrelid = 'public.quiz'::regclass and c.conname = 'quiz_after_due_check' and c.convalidated)
                = 'CHECK ((after_due = ANY (ARRAY[''keep''::text, ''stop''::text, ''until''::text, ''term''::text])))', false)
union all
select 'a last day is still stored only with until, on a piece and on a quiz',
       (select count(*) from pg_constraint c
         where (c.conrelid, c.conname) in (('public.assessment'::regclass, 'assessment_accept_until_check'), ('public.quiz'::regclass, 'quiz_accept_until_check'))
           and c.convalidated and pg_get_constraintdef(c.oid) = 'CHECK (((after_due = ''until''::text) = (accept_until IS NOT NULL)))') = 2
union all
select 'the three triggers of 2026120201 are as they were',
       (select count(*) from pg_trigger t
         where t.tgname in ('assessment_until_not_before_due', 'quiz_until_not_before_due', 'assessment_due_moves_quiz') and t.tgenabled = 'O') = 3
union all
select 'the rule: the term that holds the day, and nothing outside every term',
       public._term_last_day('[{"ordinal": 1, "label": "T1", "starts_on": "2026-09-08", "ends_on": "2026-11-13"},
                               {"ordinal": 2, "label": "T2", "starts_on": "2026-11-14", "ends_on": "2027-01-29"}]'::jsonb, date '2026-11-14')
           = date '2027-01-29'
       and public._term_last_day('[{"ordinal": 1, "label": "T1", "starts_on": "2026-09-08", "ends_on": "2026-11-13"}]'::jsonb, date '2026-11-14') is null
order by 1;
