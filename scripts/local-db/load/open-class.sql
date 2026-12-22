-- A teacher opens FullVision at one of their classes: the three questions the app asks (shared/data-landing.ts,
-- shared/data-class-bundle.ts).
\set n random(1, :classes)
select teacher, course, email from local_db.busy where n = :n \gset
begin;
select set_config('request.jwt.claims', '{"sub":":teacher","role":"authenticated"}', true);
set local role authenticated;
select public.bootstrap_teacher(':email', null);
select count(*) from public.list_teacher_courses();
select length(public.get_class_bundle(':course')::text);
commit;
