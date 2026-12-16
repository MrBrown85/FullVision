-- The fast stop for ../2026121603_categories_version.sql (2026-12-16). Not applied anywhere but a throwaway database.
--
-- Puts save_categories and reorder_categories back word for word as they were (no version, no idempotency key), with
-- their grants: a teacher (authenticated) and the service role, never a visitor or PUBLIC. From then on no save is
-- refused as stale. It touches nothing else and deletes nothing: the two columns and the trigger stay, and the
-- version goes on counting, so ../2026121603_categories_version.sql applies again after it with no device out of step.
--
-- What it does to the app: the released app that sends no version works as before. An app that sends p_if_version or
-- an idempotency key is answered "no such function" and its category saves go to its failed list, so release an app
-- without them first.
--
-- It stops with nothing changed unless: the server is PostgreSQL 17; each of the two is that file's function (or, on
-- a second run or a database that never had it, the one from before) and the only one of its name in public; the
-- running role owns it. Its last step checks both. On a database without the file it changes nothing.
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $guard$
declare
    _f    record;
    _old  text;
    _new  text;
    _me   oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo
            ('save_categories', 'public.save_categories(uuid,jsonb)', '11909dffd6a53cb70e4b139a423e9f25', 'public.save_categories(uuid,jsonb,bigint,uuid)', '852d50f3884509ac296ed385ccf6d0ff'),
            ('reorder_categories', 'public.reorder_categories(uuid[])', '6a31429145caed7f451b67850ce2ae7a', 'public.reorder_categories(uuid[],bigint,uuid)', '361394fb83dcb405b3deaff354e2766b')
            -- FINGERPRINTS-END
        ) as v(name, old_sig, before, new_sig, file)
    loop
        _old := md5(pg_get_functiondef(to_regprocedure(_f.old_sig)));
        _new := md5(pg_get_functiondef(to_regprocedure(_f.new_sig)));
        if (select count(*) from pg_proc where proname = _f.name and pronamespace = 'public'::regnamespace) <> 1 then
            raise exception '% is not one function in public. Nothing was changed.', _f.name;
        end if;
        if _new is not null and _new <> _f.file then
            raise exception '% is not as 2026121603_categories_version.sql left it (found %, expected %): something changed it since. Nothing was changed.', _f.new_sig, _new, _f.file;
        end if;
        if _old is not null and _old <> _f.before then
            raise exception '% is not the function from before 2026121603_categories_version.sql (found %). Nothing was changed.', _f.old_sig, _old;
        end if;
        if (select proowner from pg_proc where proname = _f.name and pronamespace = 'public'::regnamespace) is distinct from _me then
            raise exception 'Run this as the owner of % (% is not). Nothing was changed.', _f.name, current_user;
        end if;
    end loop;
end
$guard$;

-- The functions as they were, word for word (written here by the test script from the database before the file).
-- OLD-FUNCTIONS-BEGIN
drop function if exists public.save_categories(uuid, jsonb, bigint, uuid);
CREATE OR REPLACE FUNCTION public.save_categories(p_course_id uuid, p_categories jsonb)
 RETURNS uuid[]
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _row jsonb;
    _id uuid;
    _name text;
    _mode text;
    _ids uuid[] := '{}';
    _keep uuid[];
    _ord int := 0;
    _total numeric;
    _count int;
begin
    if (select auth.uid()) is null then
        raise exception 'not authenticated' using errcode = 'PT401';
    end if;
    if p_categories is null or jsonb_typeof(p_categories) <> 'array' then
        raise exception 'categories must be an array' using errcode = '22023';
    end if;

    perform 1 from course
     where id = p_course_id and teacher_id = (select auth.uid()) and deleted_at is null;
    if not found then
        raise exception 'course not found' using errcode = 'P0002';
    end if;

    select coalesce(sum(coalesce((e->>'weight')::numeric, 0)), 0), count(*)
      into _total, _count
      from jsonb_array_elements(p_categories) e;
    if _count > 0 and _total <> 100 then
        raise exception 'category weights must total 100 (they total %)', _total
            using errcode = '23514';
    end if;

    select coalesce(array_agg((e->>'id')::uuid), '{}')
      into _keep
      from jsonb_array_elements(p_categories) e
     where nullif(e->>'id', '') is not null;

    if _count > 0 and exists (
        select 1 from category c
         where c.course_id = p_course_id
           and not (c.id = any (_keep))
           and exists (select 1 from assessment a where a.category_id = c.id)
    ) then
        raise exception 'category in use: move its assessments to another category first'
            using errcode = 'P0001';
    end if;

    delete from category c where c.course_id = p_course_id and not (c.id = any (_keep));

    for _row in select * from jsonb_array_elements(p_categories) loop
        _name := btrim(coalesce(_row->>'name', ''));
        if _name = '' then
            raise exception 'every category needs a name' using errcode = '22023';
        end if;
        _mode := nullif(_row->>'calc_mode', '');
        if _mode is not null and _mode not in ('points', 'percent') then
            raise exception 'calc_mode must be points or percent' using errcode = '22023';
        end if;
        _id := nullif(_row->>'id', '')::uuid;
        if _id is null then
            insert into category (course_id, name, weight, display_order, calc_mode)
            values (p_course_id, _name, coalesce((_row->>'weight')::numeric, 0), _ord,
                    coalesce(_mode, 'points'))
            returning id into _id;
        else
            update category set
                name = _name,
                weight = coalesce((_row->>'weight')::numeric, 0),
                display_order = _ord,
                calc_mode = coalesce(_mode, calc_mode),
                updated_at = now()
             where id = _id and course_id = p_course_id;
            if not found then
                raise exception 'category not found' using errcode = 'P0002';
            end if;
        end if;
        _ids := _ids || _id;
        _ord := _ord + 1;
    end loop;

    return _ids;
end;
$function$;
revoke all on function public.save_categories(uuid, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.save_categories(uuid, jsonb) to authenticated, service_role;

drop function if exists public.reorder_categories(uuid[], bigint, uuid);
CREATE OR REPLACE FUNCTION public.reorder_categories(p_ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
    if (select auth.uid()) is null then
        raise exception 'not authenticated' using errcode = 'PT401';
    end if;

    update category
    set display_order = sub.idx - 1,
        updated_at    = now()
    from unnest(p_ids) with ordinality as sub(id, idx)
    where category.id = sub.id;
end;
$function$;
revoke all on function public.reorder_categories(uuid[]) from public, anon, authenticated, service_role;
grant execute on function public.reorder_categories(uuid[]) to authenticated, service_role;
comment on function public.reorder_categories(uuid[]) is 'T-UI-12 atomic reorder. display_order = position in p_ids (0-indexed). The fv_check_category_weight_sum trigger still enforces the 100% cap.';

-- OLD-FUNCTIONS-END

do $final$
declare
    _f    record;
    _md5  text;
    _got  text;
    _bad  text[] := '{}';
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo-after
            ('public.save_categories(uuid,jsonb)', '11909dffd6a53cb70e4b139a423e9f25', 'public.save_categories(uuid,jsonb,bigint,uuid)'),
            ('public.reorder_categories(uuid[])', '6a31429145caed7f451b67850ce2ae7a', 'public.reorder_categories(uuid[],bigint,uuid)')
            -- FINGERPRINTS-END
        ) as v(fn, before, new_sig)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.before then
            _bad := _bad || format('%s has md5 %s, not %s', _f.fn, _md5, _f.before);
        end if;
        if to_regprocedure(_f.new_sig) is not null then
            _bad := _bad || format('%s is still there', _f.new_sig);
        end if;
        select string_agg(w, ', ' order by w collate "C") into _got
          from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                  from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                 where p.oid = to_regprocedure(_f.fn) and a.grantee <> p.proowner) x;
        if _got is distinct from 'authenticated, service_role' then
            _bad := _bad || format('grant: %s may be run by %s, not authenticated, service_role', _f.fn, coalesce(_got, 'its owner only'));
        end if;
    end loop;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

notify pgrst, 'reload schema';

commit;
