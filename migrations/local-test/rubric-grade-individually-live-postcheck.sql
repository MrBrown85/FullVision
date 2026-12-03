-- Read-only post-check, after the apply for migrations/2026120207_rubric_grade_individually.sql (2026-12-02).
-- SELECTs only. Every row says ok. Run it with public on the search path, as Supabase's SQL tools do.
with want(sig, after_md5) as (values
    -- FINGERPRINTS-BEGIN postcheck
    ('public.fv_owns_course(uuid)', 'e3afeca06043a6e907e6f4ae777c85da'),
    ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
    ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
    ('public._touch_course_sync_cursor(uuid,text)', 'b0b9eb6dbbe09e9edc5640cde262248d'),
    ('public._touch_course_sync_cursor_from_trigger()', '225aac90e5534c2826298d084e77991c'),
    ('public._rubric_comment_list(jsonb,boolean)', '9d4ac363cc858896b9efd137afe6fd54'),
    ('public.delete_rubric(uuid)', '8800838f8148a080b9042c1e646c1ca7'),
    ('public.get_assessment_detail(uuid)', '55d1f49f14d78a713eebadfd20417afa'),
    ('student_submit.page(text,uuid,text)', 'b7a634670f440fb67b6470a2c94f8154'),
    ('public.upsert_rubric(uuid,uuid,text,jsonb,uuid,uuid,text,jsonb,jsonb,jsonb)', '7e64754cd8396070ebb676786b6d1434'),
    ('public.get_class_bundle(uuid,bigint)', 'a9019163176142907924904d9d6f6f93'),
    ('public.duplicate_course(uuid,uuid)', '4aec15d85e558a0f2b49b8027ca26063'),
    ('public.import_json_restore(jsonb,uuid)', 'f1f5a633681fc08bf509c9ed4bc7472a')
    -- FINGERPRINTS-END
)
select 'fingerprint ' || sig as check,
       case when md5(pg_get_functiondef(to_regprocedure(sig))) = after_md5 then 'ok'
            else 'NOT AS EXPECTED: ' || coalesce(md5(pg_get_functiondef(to_regprocedure(sig))), 'absent') end as value
  from want
union all select 'one upsert_rubric',
       case when (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                   where n.nspname = 'public' and p.proname = 'upsert_rubric') = 1 then 'ok' else 'NOT AS EXPECTED' end
union all select 'criterion.grade_individually: boolean, not null, default false',
       case when exists (select 1 from pg_attribute a join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
                          where a.attrelid = 'public.criterion'::regclass and a.attname = 'grade_individually'
                            and not a.attisdropped and a.attnotnull and a.atttypid = 'boolean'::regtype
                            and pg_get_expr(d.adbin, d.adrelid) = 'false') then 'ok' else 'NOT AS EXPECTED' end
-- Meaningful only right after the apply: once teachers tick a criterion this row reads NOT AS EXPECTED, as it should.
union all select 'no criterion is ticked yet (the default)',
       case when not exists (select 1 from public.criterion where grade_individually) then 'ok' else 'NOT AS EXPECTED' end
union all select 'a teacher and the service role may run upsert_rubric; a visitor may not',
       case when has_function_privilege('authenticated', 'public.upsert_rubric(uuid,uuid,text,jsonb,uuid,uuid,text,jsonb,jsonb,jsonb)', 'execute')
             and has_function_privilege('service_role', 'public.upsert_rubric(uuid,uuid,text,jsonb,uuid,uuid,text,jsonb,jsonb,jsonb)', 'execute')
             and not has_function_privilege('anon', 'public.upsert_rubric(uuid,uuid,text,jsonb,uuid,uuid,text,jsonb,jsonb,jsonb)', 'execute')
            then 'ok' else 'NOT AS EXPECTED' end;
