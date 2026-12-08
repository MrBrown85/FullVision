-- Read-only pre-check, before the apply for migrations/2026120701_card_session_until_log_out.sql (2026-12-07).
-- SELECTs only. It returns the rows that differ from what the file was written and tested against, and the count
-- rows (what the file meets). Only count rows means ready. Run it with public on the search path, as Supabase's SQL
-- tools do: an md5 of pg_get_functiondef depends on it.
with want(sig, md5) as (values
    -- The three functions the file patches, as live has them (md5 of pg_get_functiondef), and the two readers of
    -- expires_at it relies on passing a null through.
    -- FINGERPRINTS-BEGIN precheck
    ('student_submit._device_session(text)', '86d4747f0dd055fa4a61945046ca64d3'),
    ('student_submit.verify_card(text,text,text,text,text,text,text,boolean,text)', 'b08667fa6b3986c883e8250aa6289da2'),
    ('student_submit._card_lookup(text,text,text)', 'b35a926e60a39330f8851d368acec7e6'),
    ('student_submit._session_class(text,uuid)', '1ae94981ff32f804d12079a24bd7b41a'),
    ('student_submit.done(text,text)', 'a2687fa923a64b763dbbb1c5b3f1387c')
    -- FINGERPRINTS-END
),
checks(check_name, value) as (
    select 'fingerprint ' || w.sig, coalesce(md5(pg_get_functiondef(to_regprocedure(w.sig))), 'absent')
      from want w
     where md5(pg_get_functiondef(to_regprocedure(w.sig))) is distinct from w.md5
    union all
    select 'PostgreSQL major version', current_setting('server_version_num')
     where current_setting('server_version_num')::int / 10000 <> 17
    union all
    select 'device_session.expires_at is not "timestamptz not null"', coalesce(format_type(a.atttypid, a.atttypmod) || ' ' || a.attnotnull, 'absent')
      from (select 1) one
      left join pg_attribute a on a.attrelid = 'student_submit.device_session'::regclass and a.attname = 'expires_at' and not a.attisdropped
     where a.attnotnull is distinct from true or a.atttypid is distinct from 'timestamptz'::regtype
    union all
    select 'the role running this does not own device_session and the three functions', current_user::text
     where (select relowner from pg_class where oid = 'student_submit.device_session'::regclass) is distinct from (select oid from pg_roles where rolname = current_user)
        or exists (select 1 from pg_proc p
                    where p.oid in (to_regprocedure('student_submit._device_session(text)'),
                                    to_regprocedure('student_submit.verify_card(text,text,text,text,text,text,text,boolean,text)'),
                                    to_regprocedure('student_submit._card_lookup(text,text,text)'))
                      and p.proowner is distinct from (select oid from pg_roles where rolname = current_user))
    union all
    -- What the file meets.
    select 'count: sessions live now (each loses its end)', (select count(*) from student_submit.device_session where expires_at > now())::text
    union all
    select 'count: sessions past their end (left for the next card scan)', (select count(*) from student_submit.device_session where expires_at <= now())::text
    union all
    select 'count: sessions the sweep would delete (no card in them opens)',
           (select count(*) from student_submit.device_session d
             where not exists (select 1 from student_submit.device_session_enrollment x
                                 join public.student_card k on k.id = x.card_id
                                where x.session_id = d.id and k.stopped_at is null
                                  and k.works_until >= (now() at time zone 'UTC')::date - 1))::text
)
select * from checks order by check_name collate "C", value collate "C";
