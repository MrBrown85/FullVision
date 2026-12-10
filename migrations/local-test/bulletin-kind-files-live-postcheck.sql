-- Read-only post-check, after the apply of migrations/2026121001_bulletin_kind_and_files.sql (2026-12-09).
-- SELECTs only, catalog alone. Every row should say ok. Run it with public on the search path, as Supabase's SQL
-- tools do.
select check_name, case when good then 'ok' else 'NOT OK' end as result
  from (values
    -- FINGERPRINTS-BEGIN postcheck
    ('fv_private.bulletin_patched(bulletin,jsonb,boolean) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('fv_private.bulletin_patched(bulletin,jsonb,boolean)'))) is not distinct from '1bcc54d503ed3ce4853ba60bd4ec9e15'),
    ('public.edit_bulletin(uuid,jsonb,uuid) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public.edit_bulletin(uuid,jsonb,uuid)'))) is not distinct from '82e04926acae75eb5a55d409378e8555'),
    ('public.finish_bulletin_file(uuid,uuid) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public.finish_bulletin_file(uuid,uuid)'))) is not distinct from '586c687c40a8889fd2d661ee44735fb2'),
    ('fv_private.bulletin_drop_expired(uuid) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('fv_private.bulletin_drop_expired(uuid)'))) is not distinct from 'b259bfbfa5312c4e9a115f89881315ed'),
    ('public.add_bulletin_file(uuid,jsonb,uuid) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public.add_bulletin_file(uuid,jsonb,uuid)'))) is not distinct from '4439dad16ba911b3872f533dd7b91c65'),
    ('public.remove_bulletin_file(uuid,uuid) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public.remove_bulletin_file(uuid,uuid)'))) is not distinct from 'c2625868c21aebc0d1f1b4f81098e440')
    -- FINGERPRINTS-END
    ,
    ('a signed-in teacher may run add_bulletin_file and remove_bulletin_file; no visitor or service role',
     has_function_privilege('authenticated', to_regprocedure('public.add_bulletin_file(uuid,jsonb,uuid)'), 'execute')
     and has_function_privilege('authenticated', to_regprocedure('public.remove_bulletin_file(uuid,uuid)'), 'execute')
     and not has_function_privilege('anon', to_regprocedure('public.add_bulletin_file(uuid,jsonb,uuid)'), 'execute')
     and not has_function_privilege('anon', to_regprocedure('public.remove_bulletin_file(uuid,uuid)'), 'execute')
     and not has_function_privilege('service_role', to_regprocedure('public.add_bulletin_file(uuid,jsonb,uuid)'), 'execute')
     and not has_function_privilege('service_role', to_regprocedure('public.remove_bulletin_file(uuid,uuid)'), 'execute')),
    ('the two new functions run as their owner with their search path pinned',
     (select bool_and(prosecdef and proconfig = array['search_path=public, pg_temp']) from pg_proc
       where oid in (to_regprocedure('public.add_bulletin_file(uuid,jsonb,uuid)'), to_regprocedure('public.remove_bulletin_file(uuid,uuid)')))),
    ('edit_bulletin and finish_bulletin_file keep their grants (a signed-in teacher; no visitor)',
     has_function_privilege('authenticated', to_regprocedure('public.edit_bulletin(uuid,jsonb,uuid)'), 'execute')
     and has_function_privilege('authenticated', to_regprocedure('public.finish_bulletin_file(uuid,uuid)'), 'execute')
     and not has_function_privilege('anon', to_regprocedure('public.edit_bulletin(uuid,jsonb,uuid)'), 'execute')
     and not has_function_privilege('anon', to_regprocedure('public.finish_bulletin_file(uuid,uuid)'), 'execute')),
    ('no API role may run bulletin_patched or bulletin_drop_expired',
     not has_function_privilege('authenticated', to_regprocedure('fv_private.bulletin_patched(bulletin,jsonb,boolean)'), 'execute')
     and not has_function_privilege('authenticated', to_regprocedure('fv_private.bulletin_drop_expired(uuid)'), 'execute')
     and not has_function_privilege('anon', to_regprocedure('fv_private.bulletin_drop_expired(uuid)'), 'execute')),
    ('the trigger bulletin_file_removed still queues a removed file''s pages',
     exists (select 1 from pg_trigger t
              where t.tgrelid = to_regclass('public.bulletin_file') and t.tgname = 'bulletin_file_removed'
                and not t.tgisinternal and t.tgenabled = 'O' and t.tgtype = 9
                and t.tgfoid = to_regprocedure('fv_private.bulletin_file_removed()')))
  ) as v(check_name, good)
 order by check_name collate "C";
