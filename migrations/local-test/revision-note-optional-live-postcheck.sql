-- Read-only post-check, after the apply for migrations/2026120601_revision_note_optional.sql (2026-12-06).
-- SELECTs only. Every row says ok. Run it with public on the search path, as Supabase's SQL tools do.
with want(sig, after_md5) as (values
    -- FINGERPRINTS-BEGIN postcheck
    ('public.return_for_revision(uuid,uuid,jsonb,uuid)', '796642fa70d36b2ab3fbbae09c05adb2'),
    ('public.set_revision_request(uuid,jsonb,uuid)', '5b18fd3c6273ae89d9f2633a806fe679')
    -- FINGERPRINTS-END
)
select 'fingerprint ' || sig as check,
       case when md5(pg_get_functiondef(to_regprocedure(sig))) = after_md5 then 'ok'
            else 'NOT AS EXPECTED: ' || coalesce(md5(pg_get_functiondef(to_regprocedure(sig))), 'absent') end as value
  from want
union all select 'revision_request_what_to_fix_check: 0 to 2000 characters',
       case when (select pg_get_constraintdef(oid) from pg_constraint
                   where conrelid = 'public.revision_request'::regclass and conname = 'revision_request_what_to_fix_check')
                 = 'CHECK ((char_length(what_to_fix) <= 2000))' then 'ok' else 'NOT AS EXPECTED' end
union all select 'what_to_fix: still text not null',
       case when exists (select 1 from pg_attribute where attrelid = 'public.revision_request'::regclass and attname = 'what_to_fix'
                          and atttypid = 'text'::regtype and attnotnull and not attisdropped) then 'ok' else 'NOT AS EXPECTED' end
union all select 'a teacher and the service role may run both functions; a visitor may not',
       case when (select bool_and(has_function_privilege('authenticated', f, 'execute') and has_function_privilege('service_role', f, 'execute')
                                  and not has_function_privilege('anon', f, 'execute'))
                    from unnest(array['public.return_for_revision(uuid,uuid,jsonb,uuid)', 'public.set_revision_request(uuid,jsonb,uuid)']) f)
            then 'ok' else 'NOT AS EXPECTED' end;
