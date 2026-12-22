-- A teacher enters one mark, on any student and any points assessment of a class.
\set n random(1, :classes)
\set student random(1, 28)
\set work random(1, 10)
\set mark random(0, 20)
select teacher, enrollments[:student] as enrollment, works[:work] as work from local_db.busy where n = :n \gset
begin;
select set_config('request.jwt.claims', '{"sub":":teacher","role":"authenticated"}', true);
set local role authenticated;
select public.upsert_score(':enrollment', ':work', :mark);
commit;
