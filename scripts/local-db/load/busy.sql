-- What the load test's made-up teachers work on: one row for each class (load/*.sql).
set client_min_messages = warning;
drop table if exists local_db.busy;
create table local_db.busy as
select row_number() over (order by md5(c.id::text))::int as n, c.teacher_id as teacher, t.email, c.id as course,
       (select array_agg(e.id) from public.enrollment e where e.course_id = c.id) as enrollments,
       (select array_agg(a.id) from public.assessment a where a.course_id = c.id and a.score_mode = 'points') as works
  from public.course c join public.teacher t on t.id = c.teacher_id;
alter table local_db.busy add primary key (n);
analyze local_db.busy;
