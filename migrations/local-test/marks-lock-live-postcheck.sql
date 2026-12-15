-- Read-only post-check, after the apply of migrations/2026121101_marks_lock_class_first.sql. SELECTs only. Every row
-- must say ok. Run it with public on the search path.
with want(sig, md5) as (values
    -- FINGERPRINTS-BEGIN post
    ('public.upsert_rubric_score(uuid,uuid,uuid,integer,smallint,text,text,text)', '5d4d5352bf7ce3900d0a9d73ab741e07'),
    ('public.upsert_tag_score(uuid,uuid,uuid,integer,smallint,text)', '77934e0ac739b95a4fb7beba156aa0a8'),
    ('public.set_rubric_check(uuid,uuid,uuid,boolean)', '01e587ee4a729550f753f0cc4406ba49'),
    ('public.upsert_score(uuid,uuid,numeric,smallint,numeric)', 'c5d60f5578e24438ff3f1b96ebdc7421'),
    ('public.set_score_status(uuid,uuid,text)', '622c9b837b7488eec7dc432d3b6bbd38'),
    ('public.clear_score(uuid,uuid)', '240259c561c43e6f40d4f114f3d1b707'),
    ('public.clear_row_scores(uuid,uuid)', '6cca8cae1c6cd49d34b4878ff14641f6'),
    ('public.clear_column_scores(uuid)', '69002c81b7888cf2eab3dce2dc70b78c'),
    ('public.move_rubric_scores(uuid,uuid,jsonb,jsonb,uuid)', '50092881d6cb45481c4858a781ec5a73'),
    ('public.import_json_restore(jsonb,uuid)', '051589d8e2f45c5af66602aefbdbc674'),
    ('public.delete_assessment(uuid)', '3cfeec6333de8b94e29461282bea4e49'),
    ('public.delete_tag(uuid)', '199799d5401b016f9fe4b8df7295b962'),
    ('public.delete_withdrawn_student(uuid,uuid)', '21e1551ae49288597508c730a4d8f4b0'),
    ('fv_private.mark_lock_first(uuid,uuid,uuid)', 'e6ec74c7b22f6c638f024c8fbc0cb939'),
    ('fv_private.class_lock_first(uuid[])', 'ac10eb85706365f9223de9e38ca212ec'),
    ('fv_private.delete_lock_first(text,uuid)', '319a83830de75c85b97e525d1d5f8aba')
    -- FINGERPRINTS-END
), fns(sig) as (values ('fv_private.mark_lock_first(uuid,uuid,uuid)'), ('fv_private.class_lock_first(uuid[])'),
                       ('fv_private.delete_lock_first(text,uuid)')
), checks(n, name, result) as (
    select 1, 'function ' || w.sig,
           case when coalesce(md5(pg_get_functiondef(to_regprocedure(w.sig))), 'absent') = w.md5 then 'ok' else 'NOT OK' end
      from want w
    union all
    -- Every role, from the ACLs (PUBLIC is grantee 0), the edge functions' logins among them.
    select 2, 'no role but the owner and authenticated may run ' || f.sig,
           case when not exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                                  where p.oid = to_regprocedure(f.sig)
                                    and a.grantee <> p.proowner and a.grantee <> 'authenticated'::regrole) then 'ok' else 'NOT OK' end
      from fns f
    union all
    select 3, 'authenticated may run ' || f.sig,
           case when to_regprocedure(f.sig) is not null
                 and has_function_privilege('authenticated', to_regprocedure(f.sig), 'execute') then 'ok' else 'NOT OK' end
      from fns f
)
select n, name, result from checks order by n, name;
