-- Read-only fingerprint check for migrations/2026121607_categories_version.sql (2026-12-16). Not yet run on gradebook-prod.
-- ONE select, catalog only (pg_proc and pg_get_functiondef; no row of any table is read). It returns ONLY the
-- functions whose live definition differs from the one the file was built and tested against: no rows means every
-- one matches, byte for byte. First the two the file replaces; then the functions it calls or relies on (get_class_bundle answers the whole class row, which is how the version reaches the app); then the other writers its tests ran beside it.
-- Run it with public on the search path (as Supabase's SQL editor does): an md5 of pg_get_functiondef depends on it.
-- The expected values were read on a database rebuilt from the repo with scripts/db-rebuild.mjs --check, which
-- proves it equal to migrations/baseline/.
select v.sig, v.expected, coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') as live
  from (values
    -- FINGERPRINTS-BEGIN live
    ('public.save_categories(uuid,jsonb)', '11909dffd6a53cb70e4b139a423e9f25'),
    ('public.reorder_categories(uuid[])', '6a31429145caed7f451b67850ce2ae7a'),
    ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
    ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
    ('public.get_class_bundle(uuid,bigint)', 'f1a9e13f5b152e62feeda5f5fb3d934b'),
    ('public.upsert_category(uuid,uuid,text,numeric,integer,uuid)', '8b4f5ba01af0ffca54ac1d3b1975ee85'),
    ('public.delete_category(uuid)', '69811a77eef7783f0278f16a69ae7388'),
    ('public.upsert_score(uuid,uuid,numeric,smallint,numeric)', 'c5d60f5578e24438ff3f1b96ebdc7421'),
    ('student_submit.answer(text,uuid,uuid,jsonb,text)', '342ecc1d9858264f8f4b420b9934c38d')
    -- FINGERPRINTS-END
  ) as v(sig, expected)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') is distinct from v.expected
 order by v.sig collate "C";
