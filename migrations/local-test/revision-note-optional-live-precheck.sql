-- Read-only pre-check, before the apply for migrations/2026120601_revision_note_optional.sql (2026-12-06).
-- SELECTs only. It returns the rows that differ from what the file was written and tested against, and the count
-- rows (what the file meets; it changes none of them). Only count rows means ready. Run it with public on the
-- search path, as Supabase's SQL tools do.
-- Dec 6 on live: count rows 42 requests, 36 open; nothing else.
with want(sig, md5) as (values
    -- The two functions the file patches, as live has them (md5 of pg_get_functiondef).
    -- FINGERPRINTS-BEGIN precheck
    ('public.return_for_revision(uuid,uuid,jsonb,uuid)', '0f3cc087f25815ba377919f68b870f36'),
    ('public.set_revision_request(uuid,jsonb,uuid)', '6f9fb14cc1c8ced04cca7e0302c40b13')
    -- FINGERPRINTS-END
),
checks(check_name, value) as (
    select 'fingerprint ' || w.sig, coalesce(md5(pg_get_functiondef(to_regprocedure(w.sig))), 'absent')
      from want w
     where md5(pg_get_functiondef(to_regprocedure(w.sig))) is distinct from w.md5
    union all
    select 'return_for_revision or set_revision_request is not one function', n
      from (select (select count(*) from pg_proc where proname = 'return_for_revision') || ' and '
                   || (select count(*) from pg_proc where proname = 'set_revision_request') as n) t
     where n <> '1 and 1'
    union all
    select 'revision_request_what_to_fix_check', coalesce(def, 'absent')
      from (select (select pg_get_constraintdef(oid) from pg_constraint
                     where conrelid = 'public.revision_request'::regclass and conname = 'revision_request_what_to_fix_check') as def) t
     where def is distinct from 'CHECK (((char_length(what_to_fix) >= 1) AND (char_length(what_to_fix) <= 2000)))'
    union all
    select 'PostgreSQL major version', current_setting('server_version_num')
     where current_setting('server_version_num')::int / 10000 <> 17
    union all
    select 'the role running this does not own revision_request and the two functions', current_user::text
     where (select relowner from pg_class where oid = 'public.revision_request'::regclass) is distinct from (select oid from pg_roles where rolname = current_user)
        or exists (select 1 from pg_proc p
                    where p.oid in (to_regprocedure('public.return_for_revision(uuid,uuid,jsonb,uuid)'),
                                    to_regprocedure('public.set_revision_request(uuid,jsonb,uuid)'))
                      and p.proowner is distinct from (select oid from pg_roles where rolname = current_user))
    union all
    -- What the file meets. It changes none of these rows.
    select 'count: revision requests (each keeps its note)', (select count(*) from public.revision_request)::text
    union all
    select 'count: revision requests open', (select count(*) from public.revision_request where state = 'open')::text
)
select * from checks order by check_name collate "C", value collate "C";
