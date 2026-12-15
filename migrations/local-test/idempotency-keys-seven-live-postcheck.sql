-- Read-only post-check, after the apply for migrations/2026121501_idempotency_keys_seven.sql (2026-12-15).
-- SELECTs only, catalog only. Every row says ok. Run it with public on the search path, as Supabase's SQL tools do.
with want(name, old_sig, new_sig, after_md5) as (values
    -- FINGERPRINTS-BEGIN postcheck
    ('save_term_rating', 'public.save_term_rating(uuid,integer,jsonb)', 'public.save_term_rating(uuid,integer,jsonb,uuid)', '93c4268142993cc02faa11f6e74b2e70'),
    ('save_report_config', 'public.save_report_config(uuid,jsonb,text)', 'public.save_report_config(uuid,jsonb,text,uuid)', '64e06df136b44696455ff215eb8714bb'),
    ('update_course', 'public.update_course(uuid,jsonb)', 'public.update_course(uuid,jsonb,uuid)', 'd3395f642adf6bab91793182b5f099d9'),
    ('upsert_goal', 'public.upsert_goal(uuid,uuid,text)', 'public.upsert_goal(uuid,uuid,text,uuid)', 'c4c2f407c50c816c0d6fd874ba6a3503'),
    ('upsert_core_self_assessment', 'public.upsert_core_self_assessment(uuid,text,text,integer,text,text)', 'public.upsert_core_self_assessment(uuid,text,text,integer,text,text,uuid)', 'eb04b16bc2a1abe99bc67c8eda63d4c8'),
    ('upsert_reflection', 'public.upsert_reflection(uuid,uuid,text,integer)', 'public.upsert_reflection(uuid,uuid,text,integer,uuid)', 'c019fde1b7c57cee556427063bf1e031'),
    ('save_term_attendance', 'public.save_term_attendance(uuid,integer,integer,integer)', 'public.save_term_attendance(uuid,integer,integer,integer,uuid)', '30fce7ae2f0bcfb3d2ef0726e44f8924')
    -- FINGERPRINTS-END
)
select 'fingerprint ' || new_sig as check,
       case when md5(pg_get_functiondef(to_regprocedure(new_sig))) = after_md5 then 'ok'
            else 'NOT AS EXPECTED: ' || coalesce(md5(pg_get_functiondef(to_regprocedure(new_sig))), 'absent') end as value
  from want
union all
select 'one function, the keyed one: ' || name,
       case when (select count(*) from pg_proc where proname = w.name and pronamespace = 'public'::regnamespace) = 1
             and to_regprocedure(w.old_sig) is null then 'ok' else 'NOT AS EXPECTED' end
  from want w
union all
select 'a teacher and the service role may run it, a visitor and PUBLIC may not: ' || name,
       case when (select string_agg(x.w, ', ' order by x.w collate "C")
                    from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                            from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                           where p.oid = to_regprocedure(want.new_sig) and a.grantee <> p.proowner) x) = 'authenticated, service_role'
            then 'ok' else 'NOT AS EXPECTED' end
  from want;
