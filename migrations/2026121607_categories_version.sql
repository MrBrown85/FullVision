-- 2026121607_categories_version.sql: a class's categories carry a version, and a save made over an older list is
-- refused (2026-12-16). Applied Dec 16, 2026.
-- Step 3 of the move of teacher work kept only on a device to the server (docs/status/device-only-to-server.md), its
-- migration M15. Categories and their weights make the grade: this file needs Colin's review (CLAUDE.md rule 2).
--
-- THIS FILE REWRITES NO CATEGORY AND CHANGES NO GRADE. Every class gets categories_version 0. It adds two columns to
-- course and one trigger to category, and replaces save_categories and reorder_categories with the same functions
-- and two more arguments.
--
-- == What broke, and why this file ==
-- save_categories replaces a class's whole list. The check that the list had not changed on another device was made
-- in the browser: it read the server's list, compared it and then sent the save, so a save from another device could
-- land in the gap and be overwritten. Because that check needs a connection, Save Categories did not work offline:
-- the edits stayed on the one device (gb-category-draft-<class>) until the teacher came back and pressed Save again.
--
-- == What it changes ==
-- 1. course.categories_version bigint not null default 0: goes up by exactly one in each transaction that changes
--    the class's categories. course.categories_version_xact xid8: the transaction that last raised it, so one
--    transaction raises it once however many rows it writes. Neither rewrites the table.
-- 2. A trigger on category (category_list_version, fv_private.bump_categories_version(), after insert, update or
--    delete, for each row) raises it, so no writer can forget: save_categories, reorder_categories, upsert_category,
--    delete_category and the class restore are all covered without being edited. It does not touch
--    course.updated_at: the app reads "created and updated at the same moment" as "this class's settings were never
--    saved".
-- 3. save_categories(p_course_id, p_categories, p_if_version bigint default null, p_idempotency_key uuid default
--    null) and reorder_categories(p_ids, p_if_version bigint default null, p_idempotency_key uuid default null).
--    Each: the idempotency key first (the same save asked twice answers the same and writes once); then the class's
--    row is locked (FOR NO KEY UPDATE: the lock the trigger's own update takes, so two saves of one class's list run
--    one after the other, and an insert elsewhere that only checks the class exists is not held up); then, when
--    p_if_version is given and is not the class's categories_version, it stops with SQLSTATE PT409 (PostgREST
--    answers 409) and nothing is changed; otherwise the body as it was. Each ends by raising the version once if
--    this transaction has not already: an accepted save that changed no row still counts, so a device that counts
--    its own saves stays level with the server.
--    With p_if_version null each behaves exactly as before: that is what the released app sends.
-- 4. reorder_categories gains a check it lacked: every id must be a category of one class the caller owns (it
--    relied on row security alone and reordered whatever rows it could see). Otherwise "category not found" (P0002).
-- The old signatures are dropped in the same transaction (PostgREST picks a function by its argument names; two of
-- one name would make every call ambiguous), as 2026121501 did.
--
-- == What it does to existing rows ==
-- Every course row gets categories_version 0 and an empty categories_version_xact, from the columns' defaults. No
-- category row, weight or assessment changes.
--
-- == What applying it accepts ==
-- The app in teachers' browsers today calls both with their old arguments and no version: each call finds the new
-- function, saves as today, and raises the version through the trigger, so a newer app's stale save is still
-- refused. Its reorder is now refused when it names a category that is gone or another class's (it reads and compares
-- the list first, and asks the server directly, so that is a drag undone on screen, never a save left on the failed
-- list). get_class_bundle answers the whole class row, so the two columns reach the app with no change to it.
-- Grants are as before: a teacher (authenticated) and the service role may run each; a visitor (anon) and PUBLIC may
-- not. The student page's roles call neither function and write no category.
-- Not changed, and said so nobody takes it for an oversight: upsert_category and delete_category write a category
-- row first and the class row after (from the trigger), the other way round from save_categories. The app calls
-- neither. One of them against a save of the same class's list at the same moment could be cancelled as a deadlock.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; the functions it relies on are live's; each of
-- the two is live's (md5 of pg_get_functiondef, public on the search path) or, on a second run, this file's, and the
-- only function of its name in public; the running role owns it and the two tables; a teacher and the service role
-- may run it, and no one else; save_categories has no comment, and reorder_categories has only live's own (kept on the new one). Its last step checks that everything came out as written.
--
-- == What it does not depend on ==
-- Collation, locale: nothing is sorted or compared as text but md5s (collate "C"). Time zone: no time is read or
-- written. Version: the guard stops on anything but 17. Search path: the file sets its own and each function keeps
-- its own. The applying role: ownership is checked, and each function's grants are set from nothing. No non-ASCII
-- character and no backslash is in the file.
--
-- == Counts read on live before the apply (local-test/categories-version-live-counts.sql, read-only) ==
--   select count(*) from course;                        the rows that take the two defaults (no rewrite).
--   select count(*) from category;                      for scale only.
--   classes whose category weights do not total 100     expected 0; such a class's next save is refused as today.
-- Not yet read on gradebook-prod.
--
-- == Locks ==
-- Adding a column with a constant default takes course's lock for an instant and rewrites nothing. One trigger is
-- made on category. A 5 s lock timeout: if a long save holds a table, the file stops with nothing changed.
--
-- == How to apply ==
-- Only on the owner's OK (CLAUDE.md rule 1). Tested on a throwaway PostgreSQL 17, ICU en-US
-- (local-test/sections/2026-12-16-categories-version.md).
--   0. local-test/categories-version-live-fingerprints.sql, read-only. Expected: no rows.
--   1. local-test/categories-version-live-precheck.sql, read-only. Expected: no rows.
--   2. This whole file as one migration named categories_version.
--   3. local-test/categories-version-live-postcheck.sql. Every row ok.
-- Then the app's change may be released. The app sends a version only once a class load has brought one, so it also
-- works before this file and after its undo.
-- Undo: local-test/categories-version-stop.sql is the fast stop (the two functions back as they were; the trigger
-- and the columns stay and go on counting). local-test/categories-version-undo.sql is the full removal. An app that
-- sends p_if_version fails against the undone functions, so stop only after an app without it is released.
--
-- One transaction: all or nothing. Safe to run twice.
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

-- == 1. The checks, before anything changes ==
do $guard$
declare
    _f    record;
    _md5  text;
    _old  text;
    _new  text;
    _got  text;
    _me   oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    -- Relied on, as live has them.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relies
            ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
            ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
            ('public.get_class_bundle(uuid,bigint)', 'f1a9e13f5b152e62feeda5f5fb3d934b')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- The two: live's (first run) or this file's (a second run), never both, never another of the name.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('save_categories', 'public.save_categories(uuid,jsonb)', '11909dffd6a53cb70e4b139a423e9f25', 'public.save_categories(uuid,jsonb,bigint,uuid)', '852d50f3884509ac296ed385ccf6d0ff'),
            ('reorder_categories', 'public.reorder_categories(uuid[])', '6a31429145caed7f451b67850ce2ae7a', 'public.reorder_categories(uuid[],bigint,uuid)', '361394fb83dcb405b3deaff354e2766b')
            -- FINGERPRINTS-END
        ) as v(name, old_sig, before, new_sig, becomes)
    loop
        _old := md5(pg_get_functiondef(to_regprocedure(_f.old_sig)));
        _new := md5(pg_get_functiondef(to_regprocedure(_f.new_sig)));
        if (select count(*) from pg_proc where proname = _f.name and pronamespace = 'public'::regnamespace) <> 1 then
            raise exception '% is not one function in public. Nothing was changed.', _f.name;
        end if;
        if _old is null and _new is null then
            raise exception 'neither % nor % is there: % is not live''s. Nothing was changed.', _f.old_sig, _f.new_sig, _f.name;
        end if;
        if _old is not null and _old <> _f.before then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.old_sig, _old, _f.before;
        end if;
        if _new is not null and _new <> _f.becomes then
            raise exception '% already exists, and is not as this file leaves it (found %): something else made it. Nothing was changed.', _f.new_sig, _new;
        end if;
        if (select proowner from pg_proc where proname = _f.name and pronamespace = 'public'::regnamespace) is distinct from _me then
            raise exception 'Run this as the owner of % (% is not). Nothing was changed.', _f.name, current_user;
        end if;
        -- reorder_categories(uuid[]) carries live's own comment; the new function is given the same one below.
        if obj_description(to_regprocedure(_f.old_sig), 'pg_proc') is not null
           and not (_f.name = 'reorder_categories' and obj_description(to_regprocedure(_f.old_sig), 'pg_proc') = 'T-UI-12 atomic reorder. display_order = position in p_ids (0-indexed). The fv_check_category_weight_sum trigger still enforces the 100% cap.') then
            raise exception '% has a comment, which dropping it would lose. Nothing was changed.', _f.old_sig;
        end if;
        select string_agg(w, ', ' order by w collate "C") into _got
          from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                  from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                 where p.oid = coalesce(to_regprocedure(_f.old_sig), to_regprocedure(_f.new_sig)) and a.grantee <> p.proowner) x;
        if _got is distinct from 'authenticated, service_role' then
            raise exception '% may be run by %, not authenticated, service_role as tested. Nothing was changed.', _f.name, coalesce(_got, 'its owner only');
        end if;
    end loop;
    for _f in
        select c.relname, c.relowner from pg_class c
         where c.relnamespace = 'public'::regnamespace and c.relname in ('course', 'category')
    loop
        if _f.relowner is distinct from _me then
            raise exception 'Run this as the owner of % (% is not). Nothing was changed.', _f.relname, current_user;
        end if;
    end loop;
end
$guard$;

-- == 2. The columns: 0 and empty on every existing row, no table rewritten ==
alter table public.course add column if not exists categories_version bigint not null default 0;
alter table public.course add column if not exists categories_version_xact xid8;

-- == 3. The trigger: any write to a class's categories raises its version, once for each transaction ==
create or replace function fv_private.bump_categories_version()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'pg_temp'
as $function$
begin
    -- updated_at is left alone on purpose. A class being deleted has no row left to raise.
    update public.course
       set categories_version = categories_version + 1, categories_version_xact = pg_current_xact_id()
     where id = any (array[new.course_id, old.course_id])
       and categories_version_xact is distinct from pg_current_xact_id();
    return null;
end;
$function$;
revoke all on function fv_private.bump_categories_version() from public, anon, authenticated, service_role;

drop trigger if exists category_list_version on public.category;
create trigger category_list_version after insert or delete or update on public.category
    for each row execute function fv_private.bump_categories_version();

-- == 4. save_categories: a class's whole list of categories, saved at once ==
drop function if exists public.save_categories(uuid, jsonb);
CREATE OR REPLACE FUNCTION public.save_categories(p_course_id uuid, p_categories jsonb, p_if_version bigint DEFAULT NULL::bigint, p_idempotency_key uuid DEFAULT NULL::uuid)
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
    _cached jsonb;
    _version bigint;
begin
    if (select auth.uid()) is null then
        raise exception 'not authenticated' using errcode = 'PT401';
    end if;

    _cached := fv_idem_check(p_idempotency_key, 'save_categories');
    if _cached is not null then
        return array(select jsonb_array_elements_text(_cached->'ids'))::uuid[];
    end if;

    if p_categories is null or jsonb_typeof(p_categories) <> 'array' then
        raise exception 'categories must be an array' using errcode = '22023';
    end if;

    -- The class's one lock for its list: two saves of it run one after the other.
    select categories_version into _version from course
     where id = p_course_id and teacher_id = (select auth.uid()) and deleted_at is null
       for no key update;
    if not found then
        raise exception 'course not found' using errcode = 'P0002';
    end if;
    -- Made over a list that has since changed (on another device): refused, nothing changed.
    if p_if_version is not null and p_if_version <> _version then
        raise exception 'categories changed on another device' using errcode = 'PT409';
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

    -- Every accepted save raises the version once, whether a row changed or not (the trigger's own statement).
    update course set categories_version = categories_version + 1, categories_version_xact = pg_current_xact_id()
     where id = p_course_id and categories_version_xact is distinct from pg_current_xact_id();

    perform fv_idem_store(p_idempotency_key, 'save_categories', jsonb_build_object('ids', to_jsonb(_ids)));
    return _ids;
end;
$function$;
revoke all on function public.save_categories(uuid, jsonb, bigint, uuid) from public, anon, authenticated, service_role;
grant execute on function public.save_categories(uuid, jsonb, bigint, uuid) to authenticated, service_role;

-- == 5. reorder_categories: a class's categories put in a new order ==
drop function if exists public.reorder_categories(uuid[]);
CREATE OR REPLACE FUNCTION public.reorder_categories(p_ids uuid[], p_if_version bigint DEFAULT NULL::bigint, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _cached jsonb;
    _course uuid;
    _version bigint;
begin
    if (select auth.uid()) is null then
        raise exception 'not authenticated' using errcode = 'PT401';
    end if;

    _cached := fv_idem_check(p_idempotency_key, 'reorder_categories');
    if _cached is not null or coalesce(cardinality(p_ids), 0) = 0 then
        return;
    end if;

    -- The class is the first id's; it is locked before the list is read, as save_categories does.
    select c.course_id into _course from category c where c.id = p_ids[1];
    select categories_version into _version from course
     where id = _course and teacher_id = (select auth.uid())
       for no key update;
    if not found then
        raise exception 'category not found' using errcode = 'P0002';
    end if;
    if p_if_version is not null and p_if_version <> _version then
        raise exception 'categories changed on another device' using errcode = 'PT409';
    end if;
    -- Every id is a category of that one class, named once.
    if (select count(*) from category c where c.course_id = _course and c.id = any (p_ids)) <> cardinality(p_ids) then
        raise exception 'category not found' using errcode = 'P0002';
    end if;

    update category
    set display_order = sub.idx - 1,
        updated_at    = now()
    from unnest(p_ids) with ordinality as sub(id, idx)
    where category.id = sub.id;

    update course set categories_version = categories_version + 1, categories_version_xact = pg_current_xact_id()
     where id = _course and categories_version_xact is distinct from pg_current_xact_id();

    perform fv_idem_store(p_idempotency_key, 'reorder_categories', jsonb_build_object('id', _course));
end;
$function$;
revoke all on function public.reorder_categories(uuid[], bigint, uuid) from public, anon, authenticated, service_role;
grant execute on function public.reorder_categories(uuid[], bigint, uuid) to authenticated, service_role;
comment on function public.reorder_categories(uuid[], bigint, uuid) is 'T-UI-12 atomic reorder. display_order = position in p_ids (0-indexed). The fv_check_category_weight_sum trigger still enforces the 100% cap.';

-- == 6. The last check: everything as written ==
do $final$
declare
    _f    record;
    _md5  text;
    _got  text;
    _bad  text[] := '{}';
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN after
            ('public.save_categories(uuid,jsonb,bigint,uuid)', '852d50f3884509ac296ed385ccf6d0ff', 'public.save_categories(uuid,jsonb)', 'authenticated, service_role'),
            ('public.reorder_categories(uuid[],bigint,uuid)', '361394fb83dcb405b3deaff354e2766b', 'public.reorder_categories(uuid[])', 'authenticated, service_role'),
            ('fv_private.bump_categories_version()', 'b5c9a7f1f8bdb947dbb47c7c2e7204af', '', '')
            -- FINGERPRINTS-END
        ) as v(fn, becomes, old_sig, may)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.becomes then
            _bad := _bad || format('%s has md5 %s, not %s', _f.fn, _md5, _f.becomes);
        end if;
        if _f.old_sig <> '' and to_regprocedure(_f.old_sig) is not null then
            _bad := _bad || format('%s is still there', _f.old_sig);
        end if;
        select string_agg(w, ', ' order by w collate "C") into _got
          from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                  from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                 where p.oid = to_regprocedure(_f.fn) and a.grantee <> p.proowner) x;
        if coalesce(_got, '') is distinct from _f.may then
            _bad := _bad || format('grant: %s may be run by %s, not %s', _f.fn, coalesce(_got, 'its owner only'), _f.may);
        end if;
    end loop;
    if (select count(*) from pg_attribute
         where attrelid = 'public.course'::regclass and attnum > 0 and not attisdropped
           and attname in ('categories_version', 'categories_version_xact')) <> 2 then
        _bad := _bad || 'a new column is missing'::text;
    end if;
    if (select count(*) from pg_trigger where tgrelid = 'public.category'::regclass and not tgisinternal
           and tgname = 'category_list_version') <> 1 then
        _bad := _bad || 'the trigger on category is missing'::text;
    end if;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

-- PostgREST reads the new arguments at once, not at its next schema reload.
notify pgrst, 'reload schema';

commit;
