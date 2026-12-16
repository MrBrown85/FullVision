-- bank-offer-and-review-live-precheck.sql: before migrations/2026121604_bank_offer_and_review.sql is applied. READ-ONLY, catalog only.
-- Expected: no rows. A row is a reason not to apply: a function the file relies on is not the one it was tested with
-- (the last is 2026121601's clock: apply that file first), or something of the file's names is already there.
select 'relied on, and not as tested' as problem, v.fn as what,
       coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') as found
  from (values
    -- FINGERPRINTS-BEGIN relies
    ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
    ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
    ('public.fv_owns_course(uuid)', 'e3afeca06043a6e907e6f4ae777c85da'),
    ('public.fv_owns_enrollment(uuid)', '728526648388367393162be706f7f9ea'),
    ('fv_private.change_time(bigint)', 'a14aab459d4d7b19ee6eb5b4ba0d8db2')
    -- FINGERPRINTS-END
  ) as v(fn, md5)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') <> v.md5
union all
select 'already there', c.oid::regclass::text, 'a relation'
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relname in ('bank_offer', 'bank_review')
union all
select 'already there', p.oid::regprocedure::text, 'a function'
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('set_bank_offer', 'set_bank_answer', 'set_bank_review_status', 'list_bank_review')
 order by 1, 2;
