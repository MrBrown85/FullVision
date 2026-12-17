-- The fast stop for 2026121716: delete_assessment deletes again, at once, as before the file. A piece already in
-- Recently Deleted stays there, and restore_assessment, the list and the purge still work for it. Safe without the file
-- and safe twice. The full undo is recently-deleted-16-undo.sql.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;
do $guard$
begin
    if md5(pg_get_functiondef(to_regprocedure('public.delete_assessment(uuid)'))) is distinct from '3cfeec6333de8b94e29461282bea4e49'
       and md5(pg_get_functiondef(to_regprocedure('public.delete_assessment(uuid,uuid,bigint)'))) is distinct from '058c245f2d4b48a1904ef033da39c8ce' then
        raise exception 'delete_assessment is neither as 2026121716 left it nor as it was before it. Nothing was changed.';
    end if;
end
$guard$;
drop function if exists public.delete_assessment(uuid,uuid,bigint);
CREATE OR REPLACE FUNCTION public.delete_assessment(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    -- The piece, then the class, before its scores and marks go with it: the one order every writer of marks follows
    -- (2026121101).
    perform fv_private.delete_lock_first('assessment', p_id);
    delete from assessment where id = p_id;
    if not found then raise exception 'assessment not found' using errcode = 'P0002'; end if;
end; $function$;
revoke all on function public.delete_assessment(uuid) from public, anon, authenticated, service_role;
grant execute on function public.delete_assessment(uuid) to authenticated, service_role;
notify pgrst, 'reload schema';
commit;
