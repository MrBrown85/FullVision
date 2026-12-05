-- Read-only fingerprint check for migrations/2026120502_score_out_of.sql (2026-12-05). Not yet run on
-- gradebook-prod. Run it after 2026120501 (quiz overrides) is applied.
-- ONE select, catalog only (pg_proc and pg_get_functiondef; no row of any table is read). It returns ONLY the
-- functions whose live definition differs from the one the file was built and tested against: no rows means
-- every one matches, byte for byte. Run it with public on the search path (as Supabase's SQL editor does): an
-- md5 of pg_get_functiondef depends on it. The expected values were read on a database rebuilt from the repo
-- with scripts/db-rebuild.mjs --check, which proves it equal to migrations/baseline/.
select v.sig, v.expected, coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') as live
  from (values
    -- FINGERPRINTS-BEGIN live
    ('public.upsert_tag_score(uuid,uuid,uuid,integer,smallint,text)', '3a878c46479fef1f84c18ffc0802e0cf'),
    ('public._score_audit_diff(uuid,numeric,numeric,text,text)', '2f5d1bb44e726f189f029c3e955a84ea'),
    ('public.get_assessment_detail(uuid)', '55d1f49f14d78a713eebadfd20417afa'),
    ('public.get_class_bundle(uuid,bigint)', 'a9019163176142907924904d9d6f6f93'),
    ('public.get_gradebook(uuid)', '0ca28a1e62ef28fd30e9312e61346041'),
    ('public.import_json_restore(jsonb,uuid)', 'f1f5a633681fc08bf509c9ed4bc7472a'),
    ('public.upsert_score(uuid,uuid,numeric,smallint)', '4422dd90a27fea0e5f50ec2425d07bf3')
    -- FINGERPRINTS-END
  ) as v(sig, expected)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') is distinct from v.expected
 order by v.sig collate "C";
