-- Read-only. Before 2026120204_late_until_end_of_term.sql, on live: SELECTs only, it changes nothing.
-- Expected: only rows that start "count:". Any other row names what differs from what the file was tested
-- against: stop, nothing is applied. (The md5 list is built from the migration's own by late_until_term.py
-- fingerprints.)
-- Dec 1 on live: only count rows. Pieces: keep 126, stop 79, until 4. No quizzes. 21 classes, 19 with reporting
-- terms, none with terms that overlap. Of the 209 pieces, 101 have a due date inside one of their class's terms
-- (the choice is offered on those), 11 have no due date and 97 have a due date outside every term.
select v.fn as what, coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') as live, v.md5 as tested
  from (values
            -- FINGERPRINTS-BEGIN live
            ('public._fv_date(text)', '0dcf865b5254cf0f9535df0fac1cb8a4'),
            ('public.set_assessment_student_work(uuid,jsonb,uuid)', 'c58c518c44d32262b3713753b7aaac1f'),
            ('public.save_quiz(uuid,jsonb,uuid)', '0bd413e5fa6ac1ddeaec29673c791be8'),
            ('student_submit._work_window(uuid)', '904f6388c7f2b65bfb9f093f343100e4'),
            ('student_submit._quiz_window(uuid,uuid)', '2eb5a1c0652415e1cd3923b79c22b101')
            -- FINGERPRINTS-END
  ) as v(fn, md5)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') <> v.md5
union all
select v.con || ' on ' || v.tbl,
       coalesce((select pg_get_constraintdef(c.oid) from pg_constraint c
                  where c.conrelid = to_regclass(v.tbl) and c.conname = v.con and c.convalidated), 'absent'), v.def
  from (values
            ('public.assessment', 'assessment_after_due_check', 'CHECK ((after_due = ANY (ARRAY[''keep''::text, ''until''::text, ''stop''::text])))'),
            ('public.quiz', 'quiz_after_due_check', 'CHECK ((after_due = ANY (ARRAY[''keep''::text, ''stop''::text, ''until''::text])))'),
            ('public.assessment', 'assessment_accept_until_check', 'CHECK (((after_due = ''until''::text) = (accept_until IS NOT NULL)))'),
            ('public.quiz', 'quiz_accept_until_check', 'CHECK (((after_due = ''until''::text) = (accept_until IS NOT NULL)))')
  ) as v(tbl, con, def)
 where coalesce((select pg_get_constraintdef(c.oid) from pg_constraint c
                  where c.conrelid = to_regclass(v.tbl) and c.conname = v.con and c.convalidated), 'absent') <> v.def
union all
select 'public._term_last_day', 'already there', 'absent'
 where exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = '_term_last_day')
union all
select 'the server', current_setting('server_version'), 'PostgreSQL 17'
 where current_setting('server_version_num')::int / 10000 <> 17
union all
select 'the owner of public.assessment and public.quiz', string_agg(distinct pg_get_userbyid(c.relowner), ', '), current_user::text
  from pg_class c where c.oid in (to_regclass('public.assessment'), to_regclass('public.quiz'))
having bool_or(pg_get_userbyid(c.relowner) <> current_user)
union all
select 'count: pieces set to ' || a.after_due, count(*)::text, '' from public.assessment a group by a.after_due
union all
select 'count: quizzes set to ' || z.after_due, count(*)::text, '' from public.quiz z group by z.after_due
union all
select 'count: classes', count(*)::text, '' from public.course
union all
select 'count: classes with reporting terms', count(*)::text, ''
  from public.course c where jsonb_typeof(c.reporting_terms) = 'array' and jsonb_array_length(c.reporting_terms) > 0
union all
select 'count: classes with two terms that overlap (the lower number is read)', count(*)::text, ''
  from public.course c
 where exists (select 1
                 from jsonb_array_elements(case when jsonb_typeof(c.reporting_terms) = 'array' then c.reporting_terms else '[]'::jsonb end)
                          with ordinality a(t, n),
                      jsonb_array_elements(case when jsonb_typeof(c.reporting_terms) = 'array' then c.reporting_terms else '[]'::jsonb end)
                          with ordinality b(t, n)
                where a.n < b.n and public._fv_date(a.t->>'starts_on') <= public._fv_date(b.t->>'ends_on')
                  and public._fv_date(b.t->>'starts_on') <= public._fv_date(a.t->>'ends_on'))
union all
select 'count: pieces with a due date inside one of their class''s terms (the choice is offered)', count(*)::text, ''
  from public.assessment a join public.course c on c.id = a.course_id
 where exists (select 1 from jsonb_array_elements(case when jsonb_typeof(c.reporting_terms) = 'array' then c.reporting_terms else '[]'::jsonb end) t
                where public._fv_date(t->>'starts_on') <= a.due_date and a.due_date <= public._fv_date(t->>'ends_on'))
union all
select 'count: pieces with no due date', count(*)::text, '' from public.assessment a where a.due_date is null
order by 1;
