-- Read-only pre-check for migrations/2026120201_until_not_before_due.sql (2026-12-01).
-- Run on gradebook-prod before the apply: SELECTs only, it changes nothing.
-- Dec 1 on live: 1 piece (History 12, Current Events: Week of October 26) and 0 quizzes
-- wrong; none of the three functions or triggers there.
select 'pieces taking work Until a day before their due date (the file makes them Keep Accepting)' as what,
       count(*)::text as value
  from public.assessment
 where after_due = 'until' and accept_until < due_date
union all
select 'quizzes the same', count(*)::text
  from public.quiz z join public.assessment a on a.id = z.assessment_id
 where z.after_due = 'until' and z.accept_until < a.due_date
union all
select 'functions of this file already there', count(*)::text
  from (values ('public._assessment_until_not_before_due()'), ('public._quiz_until_not_before_due()'),
               ('public._assessment_due_moves_quiz()')) v(sig)
 where to_regprocedure(v.sig) is not null
union all
select 'triggers of this file already there', count(*)::text
  from pg_trigger
 where tgname in ('assessment_until_not_before_due', 'quiz_until_not_before_due', 'assessment_due_moves_quiz');
