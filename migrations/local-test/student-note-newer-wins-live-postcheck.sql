-- Read-only post-check, after the apply for migrations/2026121606_student_note_newer_wins.sql (2026-12-16).
-- SELECTs only, catalog only. Every row says ok. Run it with public on the search path, as Supabase's SQL tools do.
with want(fn, after_md5, may) as (values
    -- FINGERPRINTS-BEGIN postcheck
    ('public.set_student_note(uuid,text,uuid,bigint)', '4f3efdfd479f737483ec2da64e9719bc', 'authenticated, service_role')
    -- FINGERPRINTS-END
)
select 'fingerprint ' || fn as check,
       case when md5(pg_get_functiondef(to_regprocedure(fn))) = after_md5 then 'ok'
            else 'NOT AS EXPECTED: ' || coalesce(md5(pg_get_functiondef(to_regprocedure(fn))), 'absent') end as value
  from want
union all
select 'who may run ' || fn || ': ' || may,
       case when coalesce((select string_agg(x.w, ', ' order by x.w collate "C")
                    from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                            from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                           where p.oid = to_regprocedure(want.fn) and a.grantee <> p.proowner) x), '') = may
            then 'ok' else 'NOT AS EXPECTED' end
  from want
union all
select 'note_state is there, with row security on and its one policy',
       case when coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.note_state')), false)
             and (select count(*) from pg_policy where polrelid = to_regclass('public.note_state')
                     and polname = 'note_state_via_enrollment') = 1
            then 'ok' else 'NOT AS EXPECTED' end
union all
select 'a teacher may read and write note_state; a visitor and the service role hold no grant',
       case when (select string_agg(grantee || ' ' || privilege_type, ', ' order by grantee collate "C", privilege_type collate "C")
                    from information_schema.role_table_grants
                   where table_schema = 'public' and table_name = 'note_state'
                     and grantee in ('PUBLIC', 'anon', 'authenticated', 'service_role'))
                 = 'authenticated DELETE, authenticated INSERT, authenticated SELECT, authenticated UPDATE'
            then 'ok' else 'NOT AS EXPECTED' end
union all
select 'upsert_note and delete_note are still there, for the released app',
       case when to_regprocedure('public.upsert_note(uuid,text,uuid)') is not null
             and to_regprocedure('public.delete_note(uuid)') is not null then 'ok' else 'NOT AS EXPECTED' end;
