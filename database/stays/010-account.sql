-- A teacher's account: signing in, closing it, and keeping it after all. The site and the apps ask by today's names. fv.teacher
-- says when an account was closed, and 30 days on all of it goes, its sign-in too (functions/clear-out.sql). Today's row is kept the same for as
-- long as there is one (move/285-account.sql), and nothing here fails when today's tables are closed or gone.

-- Asked at every sign-in. deleted_at: when it was closed, so they are asked whether to keep it.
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
    -- Held until this is done: kept after all on another device meanwhile, it waits, and then finds the row made below.
    select * into _new from fv.teacher where id = _uid for share;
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
        -- Closed by hand, it is so on today's side first.
        'deleted_at', coalesce(to_jsonb(_new.gone_at), _was->'deleted_at'),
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

-- For 30 days to the moment. Nothing of it goes for an hour after that (fv.account_is_over), so it is kept whole or not at all.
create or replace function public.restore_teacher() returns void
language plpgsql security definer set search_path = '' as $$
declare
    _uid  uuid := (select auth.uid());
    _gone timestamptz;
    _kept boolean;
begin
    if _uid is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    select gone_at into _gone from fv.teacher where id = _uid for update;
    _kept := _gone >= now() - interval '30 days';
    if _kept then update fv.teacher set gone_at = null where id = _uid; end if;
    -- Closed by hand on today's side, the new one may not know yet.
    if _gone is null or _kept then
        begin
            update public.teacher set deleted_at = null where id = _uid and deleted_at >= now() - interval '30 days';
            _kept := coalesce(_kept, false) or found;
        exception when others then null;
        end;
    end if;
    if _kept is not true then raise exception 'no pending deletion found for this teacher' using errcode = 'P0002'; end if;
end;
$$;

revoke all on function public.bootstrap_teacher(text, text), public.soft_delete_teacher(), public.restore_teacher() from public, anon;
grant execute on function public.bootstrap_teacher(text, text), public.soft_delete_teacher(), public.restore_teacher() to authenticated, service_role;
