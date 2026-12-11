-- Read-only post-check, after the apply of migrations/2026121004_grade_audit_by_trigger.sql. SELECTs only. Every row
-- must say ok. Run it with public on the search path.
with want(sig, md5) as (values
    -- FINGERPRINTS-BEGIN post
    ('public.clear_column_scores(uuid)', 'bdf852d2f758a969c1100db45bf61163'),
    ('public.clear_row_scores(uuid,uuid)', 'e1047f31e6fba6bb440391d497829901'),
    ('public.clear_score(uuid,uuid)', '7f374dfd28932a48b4356ef1a6038841'),
    ('public.set_score_status(uuid,uuid,text)', '292ce14dcbd7f86d76e9afda6fa3af20'),
    ('public.upsert_score(uuid,uuid,numeric,smallint,numeric)', '3d9a25578ed55fb6645a4a9acf905f25'),
    ('public.save_term_attendance(uuid,integer,integer,integer)', '7d3e45e3d5294cd37d384389ad3d65de'),
    ('public.save_term_rating(uuid,integer,jsonb)', '007074d658bae37e5c732e5c9b2bae67'),
    ('public._score_audit_diff(uuid,numeric,numeric,text,text)', 'absent'),
    ('public._term_rating_audit_field(uuid,text,text,text)', 'absent'),
    ('fv_private.score_audit_row()', 'f52a6421688de78830673b53ff7eb69f'),
    ('fv_private.term_rating_audit_row()', 'af9b51d88381f58c9d5be00ef1787ba6'),
    ('fv_private.term_rating_audit_field(uuid,text,text,text)', '4a3a286c24acbbe48e747afc83837429'),
    ('fv_private.term_rating_lists(uuid,jsonb)', '912ad835f768c744fae7d1723b25435d')
    -- FINGERPRINTS-END
), checks(n, name, result) as (
    select 1, 'function ' || w.sig,
           case when coalesce(md5(pg_get_functiondef(to_regprocedure(w.sig))), 'absent') = w.md5 then 'ok' else 'NOT OK' end
      from want w
    union all
    select 2, 'grade_audit on ' || r, case when exists (
               select 1 from pg_trigger t where t.tgrelid = to_regclass(r) and t.tgname = 'grade_audit' and not t.tgisinternal
                  and t.tgenabled = 'O' and t.tgtype = 21 and t.tgfoid = to_regprocedure(f)) then 'ok' else 'NOT OK' end
      from (values ('public.score', 'fv_private.score_audit_row()'),
                   ('public.term_rating', 'fv_private.term_rating_audit_row()')) v(r, f)
    union all
    select 3, 'no one but the owner may run the audit writers',
           case when not exists (select 1 from pg_proc p, unnest(array['anon', 'authenticated', 'service_role']) r
                                  where p.oid in (to_regprocedure('fv_private.score_audit_row()'), to_regprocedure('fv_private.term_rating_audit_row()'),
                                                  to_regprocedure('fv_private.term_rating_audit_field(uuid,text,text,text)'))
                                    and has_function_privilege(r, p.oid, 'execute')) then 'ok' else 'NOT OK' end
    union all
    select 4, 'only a signed-in teacher may run term_rating_lists',
           case when has_function_privilege('authenticated', to_regprocedure('fv_private.term_rating_lists(uuid,jsonb)'), 'execute')
                 and not has_function_privilege('anon', to_regprocedure('fv_private.term_rating_lists(uuid,jsonb)'), 'execute')
                 and not has_function_privilege('service_role', to_regprocedure('fv_private.term_rating_lists(uuid,jsonb)'), 'execute')
                then 'ok' else 'NOT OK' end
)
select name, result from checks order by n, name;
