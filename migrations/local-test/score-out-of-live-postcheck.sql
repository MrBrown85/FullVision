-- Read-only post-check, after the apply for migrations/2026120502_score_out_of.sql (2026-12-05).
-- SELECTs only. Every row says ok. Run it with public on the search path, as Supabase's SQL tools do.
with want(sig, after_md5) as (values
    -- FINGERPRINTS-BEGIN postcheck
    ('public.upsert_tag_score(uuid,uuid,uuid,integer,smallint,text)', '3a878c46479fef1f84c18ffc0802e0cf'),
    ('public._score_audit_diff(uuid,numeric,numeric,text,text)', '2f5d1bb44e726f189f029c3e955a84ea'),
    ('public.get_assessment_detail(uuid)', '55d1f49f14d78a713eebadfd20417afa'),
    ('public.get_class_bundle(uuid,bigint)', '9f9e33b40a8761d6573f8c785bf58831'),
    ('public.get_gradebook(uuid)', '7c685561e2564210b3737d241e16d754'),
    ('public.import_json_restore(jsonb,uuid)', '5d3591e474fc32ad82af4258b87b6932'),
    ('public.upsert_score(uuid,uuid,numeric,smallint,numeric)', 'a3c481c373dc119704359008675d175f')
    -- FINGERPRINTS-END
)
select 'fingerprint ' || sig as check,
       case when md5(pg_get_functiondef(to_regprocedure(sig))) = after_md5 then 'ok'
            else 'NOT AS EXPECTED: ' || coalesce(md5(pg_get_functiondef(to_regprocedure(sig))), 'absent') end as value
  from want
union all select 'upsert_score: one function, the five-argument one',
       case when (select count(*) from pg_proc where proname = 'upsert_score') = 1
             and to_regprocedure('public.upsert_score(uuid,uuid,numeric,smallint,numeric)') is not null
            then 'ok' else 'NOT AS EXPECTED' end
union all select 'score.out_of: numeric, with its check',
       case when exists (select 1 from pg_attribute where attrelid = 'public.score'::regclass and attname = 'out_of'
                          and atttypid = 'numeric'::regtype and not attnotnull and not attisdropped)
             and exists (select 1 from pg_constraint where conrelid = 'public.score'::regclass and conname = 'score_out_of_range')
            then 'ok' else 'NOT AS EXPECTED' end
union all select 'a teacher and the service role may run upsert_score; a visitor may not',
       case when has_function_privilege('authenticated', 'public.upsert_score(uuid,uuid,numeric,smallint,numeric)', 'execute')
             and has_function_privilege('service_role', 'public.upsert_score(uuid,uuid,numeric,smallint,numeric)', 'execute')
             and not has_function_privilege('anon', 'public.upsert_score(uuid,uuid,numeric,smallint,numeric)', 'execute')
            then 'ok' else 'NOT AS EXPECTED' end
union all select 'a teacher may still run the three patched functions; a visitor may not',
       case when (select bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute'))
                    from unnest(array['public.get_class_bundle(uuid,bigint)', 'public.get_gradebook(uuid)', 'public.import_json_restore(jsonb,uuid)']) f)
            then 'ok' else 'NOT AS EXPECTED' end
-- Meaningful only right after the apply: once a quiz is confirmed with a student's own total this row reads NOT AS
-- EXPECTED, as it should.
union all select 'no score has its own total yet',
       case when not exists (select 1 from public.score where out_of is not null) then 'ok' else 'NOT AS EXPECTED' end;
