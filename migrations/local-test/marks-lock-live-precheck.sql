-- Read-only pre-check, before the apply of migrations/2026121101_marks_lock_class_first.sql (2026-12-11).
-- SELECTs only. Each row is a check, ok or NOT OK. Ready means no row NOT OK. Run it with public on the search path,
-- as Supabase's SQL tools do.
with want(sig, md5) as (values
    -- FINGERPRINTS-BEGIN pre
    ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
    ('public._grade_return_lock(uuid)', '530dca441198b1546a4ec4967cd83b9f'),
    ('public.fv_owns_course(uuid)', 'e3afeca06043a6e907e6f4ae777c85da'),
    ('public.upsert_rubric_score(uuid,uuid,uuid,integer,smallint,text,text,text)', 'dcd964d7880a6391f44de117f0002489'),
    ('public.upsert_tag_score(uuid,uuid,uuid,integer,smallint,text)', '3a878c46479fef1f84c18ffc0802e0cf'),
    ('public.set_rubric_check(uuid,uuid,uuid,boolean)', '808e93d54be8860029aadeb6fcc54d62'),
    ('public.upsert_score(uuid,uuid,numeric,smallint,numeric)', '3d9a25578ed55fb6645a4a9acf905f25'),
    ('public.set_score_status(uuid,uuid,text)', '292ce14dcbd7f86d76e9afda6fa3af20'),
    ('public.clear_score(uuid,uuid)', '7f374dfd28932a48b4356ef1a6038841'),
    ('public.clear_row_scores(uuid,uuid)', 'e1047f31e6fba6bb440391d497829901'),
    ('public.clear_column_scores(uuid)', 'bdf852d2f758a969c1100db45bf61163'),
    ('public.move_rubric_scores(uuid,uuid,jsonb,jsonb,uuid)', 'eb9e161daa032f3b272435ec52a0bc7a'),
    ('public.import_json_restore(jsonb,uuid)', '5d3591e474fc32ad82af4258b87b6932'),
    ('public.delete_assessment(uuid)', 'b0557c759c662175194a75bff27c7001'),
    ('public.delete_tag(uuid)', '47f70892bd70be92dafe0e8c7a6488de'),
    ('public.delete_withdrawn_student(uuid,uuid)', 'ad4c98f316f4f41f7ac7eec80f1c0093'),
    ('fv_private.mark_lock_first(uuid,uuid,uuid)', 'absent'),
    ('fv_private.class_lock_first(uuid[])', 'absent'),
    ('fv_private.delete_lock_first(text,uuid)', 'absent')
    -- FINGERPRINTS-END
), checks(n, name, detail, result) as (
    select 1, 'server is PostgreSQL 17', current_setting('server_version'),
           case when current_setting('server_version_num')::int / 10000 = 17 then 'ok' else 'NOT OK' end
    union all
    select 2, 'function ' || w.sig, coalesce(md5(pg_get_functiondef(to_regprocedure(w.sig))), 'absent'),
           case when coalesce(md5(pg_get_functiondef(to_regprocedure(w.sig))), 'absent') = w.md5 then 'ok' else 'NOT OK' end
      from want w
    union all
    select 3, 'authenticated may use schema fv_private', '',
           case when has_schema_privilege('authenticated', 'fv_private', 'usage') then 'ok' else 'NOT OK' end
)
select n, name, detail, result from checks order by n, name;
