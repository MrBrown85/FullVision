-- Read-only pre-check, before the apply for migrations/2026121602_term_rating_ie_date_to_approve.sql (2026-12-16).
-- Not yet run on gradebook-prod.
-- SELECTs only. It reads the catalog and one count from term_rating (never a row's words). It returns the rows that
-- differ from what the file was written and tested against: no rows means ready. (The fingerprints are
-- ie-date-to-approve-live-fingerprints.sql.) Run it as the role that will apply the file, with public on the search
-- path, as Supabase's SQL tools do.
with fn(sig) as (values ('public.save_term_rating(uuid,integer,jsonb,uuid,bigint)')),
checks(check_name, value) as (
    select 'PostgreSQL major version', current_setting('server_version_num')
     where current_setting('server_version_num')::int / 10000 <> 17
    union all
    select 'save_term_rating is not one function in public', (select count(*) from pg_proc where proname = 'save_term_rating' and pronamespace = 'public'::regnamespace)::text
     where (select count(*) from pg_proc where proname = 'save_term_rating' and pronamespace = 'public'::regnamespace) <> 1
    union all
    select 'the role running this does not own save_term_rating', current_user::text
      from fn
     where (select proowner from pg_proc where oid = to_regprocedure(fn.sig)) is distinct from (select oid from pg_roles where rolname = current_user)
    union all
    select 'who may run save_term_rating (expected authenticated, service_role)', coalesce(g, 'its owner only')
      from fn,
           lateral (select string_agg(w, ', ' order by w collate "C") as g
                      from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                              from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                             where p.oid = to_regprocedure(fn.sig) and a.grantee <> p.proowner) x) t
     where g is distinct from 'authenticated, service_role'
    union all
    select 'the role running this does not own the table term_rating', current_user::text
     where (select relowner from pg_class where oid = to_regclass('public.term_rating')) is distinct from (select oid from pg_roles where rolname = current_user)
    union all
    select 'the IE check is not the old one, worded as the file expects', coalesce(c, 'none')
      from (select string_agg(conname || ' ' || pg_get_constraintdef(oid), '; ' order by conname collate "C") as c
              from pg_constraint
             where conrelid = to_regclass('public.term_rating')
               and conname in ('term_rating_ie_needs_deadline', 'term_rating_ie_date_to_approve')) x
     where c is distinct from 'term_rating_ie_needs_deadline CHECK (((reporting_basis <> ''ie''::text) OR (ie_deadline IS NOT NULL)))'
    union all
    select 'term_rating rows that are an IE with no deadline (expected 0)', count(*)::text
      from public.term_rating where reporting_basis = 'ie' and ie_deadline is null
    having count(*) <> 0
)
select * from checks order by check_name collate "C", value collate "C";
