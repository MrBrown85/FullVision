-- The fast stop for 2026122401: delete_rubric deletes again, at once, as before the file. A rubric already in Recently
-- Deleted stays there, and restore_rubric, the list and the purge still work for it. Safe twice. The full undo is
-- rubric-recently-deleted-undo.sql.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;
do $guard$
begin
    if md5(pg_get_functiondef(to_regprocedure('public.delete_rubric(uuid)'))) is distinct from '8800838f8148a080b9042c1e646c1ca7'
       and md5(pg_get_functiondef(to_regprocedure('public.delete_rubric(uuid,uuid,bigint)'))) is distinct from '444010c99e04e29816eaaa5c584e2c38' then
        raise exception 'delete_rubric is neither as 2026122401 left it nor as it was before it. Nothing was changed.';
    end if;
end
$guard$;
drop function if exists public.delete_rubric(uuid,uuid,bigint);
CREATE OR REPLACE FUNCTION public.delete_rubric(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
    if (select auth.uid()) is null then
        raise exception 'not authenticated' using errcode = 'PT401';
    end if;

    -- assessment.rubric_id is ON DELETE SET NULL; criterion/criterion_tag/rubric_score cascade.
    delete from rubric where id = p_id;
    if not found then
        raise exception 'rubric not found' using errcode = 'P0002';
    end if;
end;
$function$;
revoke all on function public.delete_rubric(uuid) from public, anon, authenticated, service_role;
grant execute on function public.delete_rubric(uuid) to authenticated, service_role;
notify pgrst, 'reload schema';
commit;
