-- A deleted account's student cards stop at once, and its sign-in goes with the rest after 30 days. Not run on live yet.
-- Safe to run twice. Undo: 003-closing-an-account-undo.sql. IT DELETES DATA, later and by itself: it needs Colin's review.
-- What it does: changes five functions. No table and no permission.
--   fv.card_why                  a card opens nothing while its class's teacher has closed their account
--   fv.clear_out                 the nightly job. 30 days after an account was closed, once its classes have gone, its sign-in goes too:
--                                the email, the name, the password, and where it is signed in
--   soft_delete_teacher, restore_teacher, bootstrap_teacher (stays/010-account.sql)
--                                closing an account, or keeping it, is known to the new tables in that moment, not the night after
-- Existing data: running it changes no row. Part 1 counts who it would reach. From then on, each night, a sign-in is deleted for good when
-- its account was closed 30 days before and its classes have gone. That can't be undone: a backup is the only way back.
-- Never one that is kept after all, and nobody else's (database/tests/clear-out.test.mjs, database/move/tests/account.test.mjs).
-- LOCKS: none that a teacher or student waits for. If a function can't be had in 5 seconds it stops, and nothing has changed: run it again.

-- ===== PART 1. LOOK ONLY. Changes nothing (the transaction may only read). =====
begin;
set transaction read only;
select x.name as what, 'before' as should,
       case md5(p.prosrc) when x.before then 'before' when x.after then 'after' else 'ANOTHER: do not run part 2' end as found
  from (values
             ('fv.card_why(uuid)', '46a9780fc152bb6ab267ac357693dd3a', '48480de8e92d6cae1e2f837a389df42a'),
             ('fv.clear_out()', '969b3f11a2afe00bf57e169f51c3c1bb', '1b7ac1baa238dbf7a2642cfa64abae11'),
             ('public.bootstrap_teacher(text, text)', '217e6c0a73625c8b4ee430b5f6fbf2e8', '55653ccc1c46867b5b178e5114e06f93'),
             ('public.soft_delete_teacher()', '77de301ccee7dbb8a623ec993a456bf3', '5737841cf31b156b2ddbf8b19f3295ef'),
             ('public.restore_teacher()', '88c2b16b0f10aa0e98a71543d74131ac', '607649bceb567509f838a660946dd3bb')) x (name, before, after)
  left join pg_proc p on p.oid = to_regprocedure(x.name)
union all select 'accounts closed now', 'LOOK', count(*)::text from fv.teacher where gone_at is not null
union all select 'of those, closed 30 days ago: their sign-ins go the first night', 'LOOK', count(*)::text from fv.teacher where gone_at < now() - interval '30 days'
union all select 'cards that stop opening when part 2 runs', 'LOOK', count(*)::text
  from fv.card k join fv.class_adult a on a.class_id = k.class_id and a.role = 'owner' join fv.teacher t on t.id = a.teacher_id
 where t.gone_at is not null and k.stopped_at is null
union all select 'may delete a sign-in', 'true', has_table_privilege('postgres', 'auth.users', 'DELETE')::text;
commit;

-- ===== PART 2. CHANGE IT. Changes no row. =====
begin;
set local lock_timeout = '5s';
do $guard$ declare _f record; begin
    for _f in select * from (values
             ('fv.card_why(uuid)', '46a9780fc152bb6ab267ac357693dd3a', '48480de8e92d6cae1e2f837a389df42a'),
             ('fv.clear_out()', '969b3f11a2afe00bf57e169f51c3c1bb', '1b7ac1baa238dbf7a2642cfa64abae11'),
             ('public.bootstrap_teacher(text, text)', '217e6c0a73625c8b4ee430b5f6fbf2e8', '55653ccc1c46867b5b178e5114e06f93'),
             ('public.soft_delete_teacher()', '77de301ccee7dbb8a623ec993a456bf3', '5737841cf31b156b2ddbf8b19f3295ef'),
             ('public.restore_teacher()', '88c2b16b0f10aa0e98a71543d74131ac', '607649bceb567509f838a660946dd3bb')) x (name, before, after) loop
        if not exists (select 1 from pg_proc p where p.oid = to_regprocedure(_f.name) and md5(p.prosrc) in (_f.before, _f.after)) then
            raise exception '% is not the one expected, so nothing changed', _f.name; end if;
    end loop;
end $guard$;

create or replace function fv.card_why(p_card uuid) returns text
language sql stable set search_path = '' as $$
    select case
               when k.stopped_at is not null then 'stopped'
               when c.gone_at is not null or s.gone_at is not null then 'not found'
               -- Its teacher closed their account: nobody would see what a student hands in. Kept after all, it opens again.
               when exists (select 1 from fv.class_adult a join fv.teacher t on t.id = a.teacher_id
                             where a.class_id = c.id and a.role = 'owner' and t.gone_at is not null) then 'not found'
               when not c.student_page or s.page_paused then 'closed'
               when (now() at time zone fv.zone(c.time_zone))::date > coalesce(c.cards_work_until, k.works_until) then 'expired'
               when k.locked_at is not null then 'locked' end
      from fv.card k join fv.student s on s.id = k.student_id join fv.class c on c.id = k.class_id
     where k.id = p_card
$$;

create or replace procedure fv.clear_out()
language plpgsql as $$
declare
    _c     record;
    _t     record;
    _wrong text;
begin
    -- While today's database is there, an account is closed and kept after all on that side (README.md, "Accounts").
    if to_regclass('public.teacher') is not null then
        update fv.teacher n set gone_at = t.deleted_at from public.teacher t where t.id = n.id and t.deleted_at is distinct from n.gone_at;
    end if;
    -- One whose sign-in was deleted is closed from the night after.
    update fv.teacher t set gone_at = now() where t.gone_at is null and not exists (select 1 from auth.users u where u.id = t.id);
    commit;
    delete from fv.card_guess where at < now() - interval '1 day';
    delete from fv.card_use where at < now() - interval '1 day';
    commit;
    for _c in select id from fv.class order by id loop
        begin
            if fv.class_is_over(_c.id) then perform fv.class_forget(_c.id);
            else perform fv.class_clear(_c.id); end if;
        exception when others then
            _wrong := concat_ws(', ', _wrong, _c.id || ' ' || sqlstate);
        end;
        commit;
    end loop;
    -- Then the account, and with it the sign-in: the email, the name and the password. One kept after all meanwhile stays.
    for _t in select id from fv.teacher t where fv.account_is_over(t.id)
                 and not exists (select 1 from fv.class_adult a where a.teacher_id = t.id and a.role = 'owner') order by id loop
        begin
            delete from fv.teacher where id = _t.id and gone_at < now() - interval '30 days';
            if found then delete from auth.users where id = _t.id; end if;
        exception when others then
            _wrong := concat_ws(', ', _wrong, _t.id || ' ' || sqlstate);
        end;
        commit;
    end loop;
    if _wrong is not null then raise exception 'not cleared out: %', _wrong; end if;
end;
$$;

create or replace function public.bootstrap_teacher(p_email text, p_display_name text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _uid   uuid := (select auth.uid());
    _email text := coalesce(nullif(btrim((select auth.jwt()) ->> 'email'), ''), p_email);
    _new   fv.teacher;
    _was   jsonb;
    _likes jsonb;
begin
    if _uid is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    select * into _new from fv.teacher where id = _uid;
    -- Today's own rows, which going back needs.
    begin
        if not exists (select 1 from public.teacher where id = _uid) then
            perform public._fv_release_orphan_teacher_email();
            -- Closed, it is made closed: signing in to one alone never keeps it.
            insert into public.teacher (id, email, display_name, deleted_at) values (_uid, _email, p_display_name, _new.gone_at) on conflict (id) do nothing;
        end if;
        insert into public.teacher_preference (teacher_id) values (_uid) on conflict (teacher_id) do nothing;
    exception when others then null;
    end;
    begin
        _was := (select to_jsonb(t) from public.teacher t where t.id = _uid);
        _likes := (select to_jsonb(p) from public.teacher_preference p where p.teacher_id = _uid);
    exception when others then null;
    end;
    return jsonb_build_object(
        'id', _uid, 'email', coalesce(_was->>'email', _email), 'display_name', coalesce(_was->>'display_name', nullif(_new.name, ''), p_display_name),
        'created_at', coalesce(_was->'created_at', to_jsonb(coalesce(_new.created_at, now()))),
        'deleted_at', case when _new.id is null then _was->'deleted_at' else to_jsonb(_new.gone_at) end,
        'preferences', jsonb_build_object(
            'active_course_id', _likes->'active_course_id', 'view_mode', _likes->'view_mode', 'mobile_view_mode', _likes->'mobile_view_mode',
            'mobile_sort_mode', _likes->'mobile_sort_mode', 'card_widget_config', _likes->'card_widget_config', 'dashboard_prefs', _likes->'dashboard_prefs'));
end;
$$;

create or replace function public.soft_delete_teacher() returns void
language plpgsql security definer set search_path = '' as $$
declare
    _uid uuid := (select auth.uid());
begin
    if _uid is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    -- Closed already, its 30 days go on from then.
    insert into fv.teacher as t (id, gone_at) values (_uid, now()) on conflict (id) do update set gone_at = coalesce(t.gone_at, excluded.gone_at);
    begin
        update public.teacher t set deleted_at = n.gone_at from fv.teacher n where t.id = _uid and n.id = _uid;
    exception when others then null;
    end;
end;
$$;

create or replace function public.restore_teacher() returns void
language plpgsql security definer set search_path = '' as $$
declare
    _uid uuid := (select auth.uid());
begin
    if _uid is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    update fv.teacher set gone_at = null where id = _uid and gone_at is not null;
    if not found then raise exception 'no pending deletion found for this teacher' using errcode = 'P0002'; end if;
    begin
        update public.teacher set deleted_at = null where id = _uid;
    exception when others then null;
    end;
end;
$$;

revoke all on function public.bootstrap_teacher(text, text), public.soft_delete_teacher(), public.restore_teacher() from public, anon;
grant execute on function public.bootstrap_teacher(text, text), public.soft_delete_teacher(), public.restore_teacher() to authenticated, service_role;
commit;

-- Then run part 1 again: its first five lines say 'after'.
