-- Read-only post-check, after the apply of migrations/2026121005_mark_audit.sql. SELECTs only. Every row must say
-- ok. Run it with public on the search path.
with want(sig, md5) as (values
    -- FINGERPRINTS-BEGIN post
    ('public.fv_retention_cleanup()', '3c196d813950a92e1838e4de40f87887'),
    ('fv_private.mark_audit_row()', 'b93b65c30f8817f74ade3f166164dbb2'),
    ('fv_private.mark_audit_gone()', '81729d83da2f75d5d38238a19f05449b')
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
    select 3, 'mark_audit_gone on ' || r, case when exists (
               select 1 from pg_trigger t where t.tgrelid = to_regclass(r) and t.tgname = 'mark_audit_gone' and not t.tgisinternal
                  and t.tgenabled = 'O' and t.tgtype = 8 and t.tgoldtable = 'old_rows'
                  and t.tgfoid = to_regprocedure('fv_private.mark_audit_gone()')) then 'ok' else 'NOT OK' end
      from (values ('public.enrollment'), ('public.assessment')) v(r)
    union all
    -- Every role, from the ACLs (PUBLIC is grantee 0), the edge functions' logins among them.
    select 4, 'no role but the owner may run the two history functions',
           case when not exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                                  where p.oid in (to_regprocedure('fv_private.mark_audit_row()'), to_regprocedure('fv_private.mark_audit_gone()'))
                                    and a.grantee <> p.proowner)
                then 'ok' else 'NOT OK' end
    union all
    select 5, 'mark_audit: row security on, one read policy; no role but the owner may write it, only authenticated may read it',
           case when (select relrowsecurity from pg_class where oid = to_regclass('public.mark_audit'))
                 and (select count(*) from pg_policy where polrelid = to_regclass('public.mark_audit')) = 1
                 and exists (select 1 from pg_policy where polrelid = to_regclass('public.mark_audit') and polname = 'mark_audit_read' and polcmd = 'r')
                 and has_table_privilege('authenticated', 'public.mark_audit', 'select')
                 and not exists (select 1 from pg_class c, aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a
                                  where c.oid = to_regclass('public.mark_audit') and a.grantee <> c.relowner
                                    and not (a.grantee = 'authenticated'::regrole and a.privilege_type = 'SELECT'))
                then 'ok' else 'NOT OK' end
    union all
    select 6, 'mark_audit has same_teacher', case when exists (
               select 1 from pg_trigger t where t.tgrelid = to_regclass('public.mark_audit') and t.tgname = 'same_teacher'
                  and not t.tgisinternal and t.tgenabled = 'O') then 'ok' else 'NOT OK' end
)
select name, result from checks order by n, name;
