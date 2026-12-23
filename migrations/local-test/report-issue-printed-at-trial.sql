-- The trial for ../2026122302_report_issue_printed_at.sql, on the local copy only (docs/database-rebuild.md). Each line
-- answers "what | what the function did". Run it before the file, after it, and after the undo; everything is undone.
begin;
create temp table t (n serial, what text, did text) on commit drop;
create temp table two on commit drop as
    select c.teacher_id as teacher, c.id as course,
           (select e.id from public.enrollment e where e.course_id = c.id order by e.id limit 1) as enrollment
      from (select distinct on (teacher_id) * from public.course order by teacher_id, id) c
     order by c.teacher_id limit 2;
grant all on t, two to authenticated;
grant usage on sequence t_n_seq to authenticated;

-- One call by name, as PostgREST makes it: `args` is what the app sends beside the class and its student.
create function pg_temp.try(what text, args text, whose int default 1, course_of int default 1, student_of int default 1)
returns void language plpgsql as $f$
declare
    _course uuid := (select course from two order by teacher offset course_of - 1 limit 1);
    _student uuid := (select enrollment from two order by teacher offset student_of - 1 limit 1);
    _r jsonb; _did text;
begin
    perform set_config('request.jwt.claims',
        jsonb_build_object('sub', (select teacher from two order by teacher offset whose - 1 limit 1), 'role', 'authenticated')::text, true);
    begin
        execute format($q$select public.create_report_issue(p_course_id => %L, p_term => 1, p_term_label => 'Term 1',
            p_paper => 'letter', p_form => '{"one": {}}', p_students => %L%s)$q$, _course,
            jsonb_build_array(jsonb_build_object('enrollment_id', _student, 'sheets', 1, 'hash', 'h', 'html', 'x')), args)
            into _r;
        -- The day the list gives, which is what Copies shows.
        select format('saved, %s days ago, %s row(s) in the list', round(extract(epoch from now() - (i->>'issued_at')::timestamptz) / 86400),
                      jsonb_array_length(l)) into _did
          from public.list_report_issues(_course) l, jsonb_array_elements(l) i where i->>'id' = _r->>'id';
    exception when others then
        _did := 'refused ' || sqlstate;
    end;
    insert into t (what, did) values (what, _did);
end $f$;

set local role authenticated;
select pg_temp.try('As the app sends it today, no age', ', p_idempotency_key => gen_random_uuid()');
select pg_temp.try('Printed 18 days ago', format(', p_idempotency_key => %L, p_made_ms_ago => %s', '00000000-0000-4000-8000-000000000001', 18 * 86400000::bigint));
select pg_temp.try('The same again, same key', format(', p_idempotency_key => %L, p_made_ms_ago => %s', '00000000-0000-4000-8000-000000000001', 19 * 86400000::bigint));
select pg_temp.try('The same key, no age', format(', p_idempotency_key => %L', '00000000-0000-4000-8000-000000000001'));
select pg_temp.try('An age of null', ', p_made_ms_ago => null');
select pg_temp.try('A day in the future', ', p_made_ms_ago => -86400000');
select pg_temp.try('Ten years ago', format(', p_made_ms_ago => %s', 3650 * 86400000::bigint));
select pg_temp.try('Another teacher''s class', ', p_made_ms_ago => 86400000', whose => 2);
select pg_temp.try('A student of another class', ', p_made_ms_ago => 86400000', student_of => 2);
reset role;
select what || ' | ' || did from t order by n;
rollback;

-- A visitor may not run it at all.
select 'A visitor may run it | ' || string_agg(has_function_privilege('anon', oid, 'execute')::text, ',') ||
       '; a teacher may | ' || string_agg(has_function_privilege('authenticated', oid, 'execute')::text, ',')
  from pg_proc where proname = 'create_report_issue';
