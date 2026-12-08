-- Read-only post-check, after the apply for migrations/2026120701_card_session_until_log_out.sql (2026-12-07).
-- SELECTs only. Every row says ok. Run it with public on the search path, as Supabase's SQL tools do.
with want(sig, after_md5) as (values
    -- FINGERPRINTS-BEGIN postcheck
    ('student_submit._device_session(text)', 'f3ad74df476d323788b324739fea6aa7'),
    ('student_submit.verify_card(text,text,text,text,text,text,text,boolean,text)', '74941e17ae9e0e84fa109e7e30a1617f'),
    ('student_submit._card_lookup(text,text,text)', 'aa8e522d1d61d8acfe921fb798bb9792')
    -- FINGERPRINTS-END
)
select 'fingerprint ' || sig as check,
       case when md5(pg_get_functiondef(to_regprocedure(sig))) = after_md5 then 'ok'
            else 'NOT AS EXPECTED: ' || coalesce(md5(pg_get_functiondef(to_regprocedure(sig))), 'absent') end as value
  from want
union all select 'device_session.expires_at: timestamptz, may be null',
       case when exists (select 1 from pg_attribute where attrelid = 'student_submit.device_session'::regclass and attname = 'expires_at'
                          and atttypid = 'timestamptz'::regtype and not attnotnull and not attisdropped) then 'ok' else 'NOT AS EXPECTED' end
union all select 'no live session has an end',
       case when not exists (select 1 from student_submit.device_session where expires_at > now()) then 'ok' else 'NOT AS EXPECTED' end
union all select 'only the edge function may run the three functions; a visitor or a teacher may not',
       case when (select bool_and(not has_function_privilege('anon', f, 'execute') and not has_function_privilege('authenticated', f, 'execute'))
                    from unnest(array['student_submit._device_session(text)',
                                      'student_submit.verify_card(text,text,text,text,text,text,text,boolean,text)',
                                      'student_submit._card_lookup(text,text,text)']) f)
             and has_function_privilege('service_role', 'student_submit.verify_card(text,text,text,text,text,text,text,boolean,text)', 'execute')
            then 'ok' else 'NOT AS EXPECTED' end;
