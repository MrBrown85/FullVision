-- Read-only post-check, after the apply for migrations/2026121605_term_rating_ie_date_to_approve.sql (2026-12-16).
-- SELECTs only; from term_rating it reads two counts, never a row's words. Every row says ok. Run it with public on
-- the search path, as Supabase's SQL tools do.
with want(fn, after_md5, may) as (values
    -- FINGERPRINTS-BEGIN postcheck
    ('public.save_term_rating(uuid,integer,jsonb,uuid,bigint)', 'c4411f6e6fd4b461ee3678324fbfc9a6', 'authenticated, service_role')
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
select 'save_term_rating is one function in public',
       case when (select count(*) from pg_proc where proname = 'save_term_rating' and pronamespace = 'public'::regnamespace) = 1
            then 'ok' else 'NOT AS EXPECTED' end
union all
select 'the new check is there, worded as the file writes it, and checked against every row',
       case when (select count(*) from pg_constraint
                   where conrelid = 'public.term_rating'::regclass and conname = 'term_rating_ie_date_to_approve' and convalidated
                     and pg_get_constraintdef(oid) = 'CHECK (((reporting_basis <> ''ie''::text) OR (ie_deadline IS NOT NULL) OR (approved_at IS NULL)))') = 1
            then 'ok' else 'NOT AS EXPECTED' end
union all
select 'the old check is gone',
       case when not exists (select 1 from pg_constraint
                              where conrelid = 'public.term_rating'::regclass and conname = 'term_rating_ie_needs_deadline')
            then 'ok' else 'NOT AS EXPECTED' end
union all
select 'no approved row is an IE with no deadline',
       case when (select count(*) from public.term_rating
                   where reporting_basis = 'ie' and ie_deadline is null and approved_at is not null) = 0
            then 'ok' else 'NOT AS EXPECTED' end;
