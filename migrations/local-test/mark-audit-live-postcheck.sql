-- Read-only post-check, after the apply of migrations/2026121005_mark_audit.sql. SELECTs only. Every row must say
-- ok. Run it with public on the search path.
with want(sig, md5) as (values
    -- FINGERPRINTS-BEGIN post
    ('public.fv_retention_cleanup()', '3c196d813950a92e1838e4de40f87887'),
    ('fv_private.mark_audit_row()', '5e1f57764bda678baeeceae5512c6d57')
    -- FINGERPRINTS-END
), checks(n, name, result) as (
    select 1, 'function ' || w.sig,
           case when coalesce(md5(pg_get_functiondef(to_regprocedure(w.sig))), 'absent') = w.md5 then 'ok' else 'NOT OK' end
      from want w
    union all
    select 2, 'mark_audit on ' || r, case when exists (
               select 1 from pg_trigger t where t.tgrelid = to_regclass(r) and t.tgname = 'mark_audit' and not t.tgisinternal
                  and t.tgenabled = 'O' and t.tgtype = 29 and t.tgfoid = to_regprocedure('fv_private.mark_audit_row()')
                  and encode(t.tgargs, 'escape') = k || '\000') then 'ok' else 'NOT OK' end
      from (values ('public.rubric_score', 'rubric'), ('public.tag_score', 'tag'), ('public.rubric_check_score', 'check')) v(r, k)
    union all
    select 3, 'no role but the owner may run fv_private.mark_audit_row',
           case when not exists (select 1 from unnest(array['anon', 'authenticated', 'service_role']) r
                                  where has_function_privilege(r, to_regprocedure('fv_private.mark_audit_row()'), 'execute'))
                then 'ok' else 'NOT OK' end
    union all
    select 4, 'mark_audit: row security on, one read policy, a signed-in teacher may only read it',
           case when (select relrowsecurity from pg_class where oid = to_regclass('public.mark_audit'))
                 and (select count(*) from pg_policy where polrelid = to_regclass('public.mark_audit')) = 1
                 and exists (select 1 from pg_policy where polrelid = to_regclass('public.mark_audit') and polname = 'mark_audit_read' and polcmd = 'r')
                 and has_table_privilege('authenticated', 'public.mark_audit', 'select')
                 and not exists (select 1 from information_schema.role_table_grants g
                                  where g.table_schema = 'public' and g.table_name = 'mark_audit'
                                    and g.grantee in ('PUBLIC', 'anon', 'authenticated', 'service_role')
                                    and not (g.grantee = 'authenticated' and g.privilege_type = 'SELECT'))
                then 'ok' else 'NOT OK' end
    union all
    select 5, 'mark_audit has same_teacher', case when exists (
               select 1 from pg_trigger t where t.tgrelid = to_regclass('public.mark_audit') and t.tgname = 'same_teacher'
                  and not t.tgisinternal and t.tgenabled = 'O') then 'ok' else 'NOT OK' end
)
select name, result from checks order by n, name;
