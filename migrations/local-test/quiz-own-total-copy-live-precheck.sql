-- Read-only pre-check for migrations/2026120504_quiz_own_total_copy.sql (2026-12-05). SELECTs only. Rows that
-- differ from what the file was written against, and two count rows (the file changes none). Ready means: only the
-- count rows, both 0 (the file stops if the second is not 0). Run it with public on the search path.
with want(sig, md5) as (values
    ('public._grade_copy(uuid,uuid)', 'd6ae115df5d072e442a2a2a686e694f2'),
    ('public._grade_copy_in_use(jsonb,uuid)', 'befe9f034ce927b2abdf8c8825c402bd'),
    ('public._grade_copy_remap(jsonb,jsonb,jsonb,jsonb)', '9c161107ce8c9b37c7f7b785f8359d2d'),
    ('public.get_withdrawn_student_records(uuid)', 'c0938a84a84fbff35e983a2138f69414')
),
checks(check_name, value) as (
    select 'fingerprint ' || w.sig, coalesce(md5(pg_get_functiondef(to_regprocedure(w.sig))), 'absent')
      from want w
     where md5(pg_get_functiondef(to_regprocedure(w.sig))) is distinct from w.md5
    union all
    select 'PostgreSQL major version', current_setting('server_version_num')
     where current_setting('server_version_num')::int / 10000 <> 17
    union all
    select 'public.score.out_of is missing: apply 2026120502 first', 'absent'
     where not exists (select 1 from pg_attribute where attrelid = to_regclass('public.score') and attname = 'out_of' and not attisdropped)
    union all
    select 'count: scores with their own total', (select count(*) from public.score where out_of is not null)::text
    union all
    select 'count: of those, with a grade_return row (the file stops unless 0)',
           (select count(*) from public.score s join public.grade_return g on g.enrollment_id = s.enrollment_id and g.assessment_id = s.assessment_id
             where s.out_of is not null)::text
)
select * from checks order by check_name collate "C", value collate "C";
