-- One change, dated and landed, or refused alone: a mistake in it takes back only what it did. Anything that is not the
-- change's own fault (a dropped connection, a time limit) raises, and the device sends it again.
create function fv.land_change(p_class uuid, p_device uuid, p_sent jsonb, p_may_edit boolean) returns jsonb
language plpgsql set search_path = '' as $$
declare
    _c      fv.change;
    _edit   jsonb;
    _passed jsonb := '[]';
    _why    text;
    _held   boolean := fv.class_holds(p_class);
    _rule   text;
begin
    select * into _c from fv.change where id = (p_sent->>'id')::uuid;
    if found then
        if _c.class_id <> p_class or _c.made_by <> (select auth.uid()) then
            raise exception 'not your change' using errcode = '42501';
        end if;
        return _c.outcome;
    end if;

    -- The server's clock less the change's age, but after everything this device did to this class before it.
    update fv.device_class set last_made_at = greatest(last_made_at + interval '1 microsecond', clock_timestamp()
               - least(greatest(coalesce((p_sent->>'age')::numeric, 0), 0), 15552000000) * interval '1 millisecond')
     where device_id = p_device and class_id = p_class returning last_made_at into _c.made_at;
    _c.id        := (p_sent->>'id')::uuid;
    _c.class_id  := p_class;
    _c.device_id := p_device;
    _c.made_by   := (select auth.uid());
    _c.undoes    := (p_sent->>'undoes')::uuid;
    _c.is_withdrawn := false;
    _c.landed_at := clock_timestamp();
    _c.outcome   := jsonb_build_object('id', _c.id, 'is', 'done', 'passedOver', _passed);
    begin
        if not p_may_edit then raise exception 'not allowed' using errcode = '22023'; end if;
        update fv.class_log set number = number + 1 where class_id = p_class returning number into _c.number;
        insert into fv.change select _c.*;
        set constraints fv.already_in deferred;
        if _c.undoes is not null then perform fv.mark_undo(_c); end if;
        _passed := fv.things_land(_c, coalesce(p_sent->'edits', '[]'));
        set constraints fv.already_in immediate;
        perform fv.files_fit(_c);
        for _edit in select * from jsonb_array_elements(coalesce(p_sent->'edits', '[]')) e where not e ? 'thing' loop
            _why := case when _edit->>'part' = 'return' then fv.mark_return_press(_c, _edit)
                         else fv.mark_land(_c, _edit) end;
            if _why is not null then
                _passed := _passed || (_edit - 'put' || jsonb_build_object('why', _why));
            end if;
        end loop;
        if _held and not fv.class_holds(p_class) then perform fv.mark_return_all(_c); end if;
        perform fv.mark_return_follow(_c);
        perform fv.mark_return_on_save(_c);
        perform fv.mark_return_note(_c);
        if _passed <> '[]' then
            _c.outcome := _c.outcome || jsonb_build_object('passedOver', _passed);
            update fv.change set outcome = _c.outcome, kept_body = p_sent where id = _c.id;
        end if;
    exception when integrity_constraint_violation or data_exception or sqlstate 'FV001' then
        get stacked diagnostics _rule = constraint_name;
        _c.number    := null;
        _c.kept_body := p_sent;
        _c.outcome   := jsonb_build_object('id', _c.id, 'is', 'refused',
                                           'why', case when not p_may_edit then 'not allowed'
                                                       when _rule = 'already_in' then 'already in'
                                                       when sqlstate = 'FV001' then sqlerrm else 'not possible' end);
        insert into fv.change select _c.*;
    end;
    return _c.outcome;
end;
$$;

-- The one door for a class: takes the changes a device has waiting, oldest first, and answers what became of each, with
-- everything that has changed since the number the device holds (null: it holds nothing).
create function public.exchange(p_device uuid, p_class uuid, p_since bigint, p_changes jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _me       uuid := (select auth.uid());
    _log      fv.class_log;
    _sent     jsonb;
    _outcomes jsonb := '[]';
    _whole    boolean;
begin
    if _me is null then raise exception 'not signed in' using errcode = '42501'; end if;
    perform fv.class_begin(p_class, _me, p_changes);
    if not fv.may(p_class, 'view') then raise exception 'not your class' using errcode = '42501'; end if;

    if jsonb_array_length(p_changes) > 0 then
        insert into fv.class_log (class_id) values (p_class) on conflict do nothing;
        perform 1 from fv.class_log where class_id = p_class for update;
        insert into fv.device (id, teacher_id) values (p_device, _me) on conflict do nothing;
        perform 1 from fv.device where id = p_device and teacher_id = _me for update;
        if not found then raise exception 'not your device' using errcode = '42501'; end if;
        insert into fv.device_class (device_id, class_id) values (p_device, p_class) on conflict do nothing;
        for _sent in select * from jsonb_array_elements(p_changes) loop
            _outcomes := _outcomes || fv.land_change(p_class, p_device, _sent, fv.may(p_class, 'edit'));
        end loop;
    end if;

    -- After the class's log, as everything else that takes both does. A look that may only read leaves it (public.move_read).
    if current_setting('transaction_read_only') = 'off' then
        update fv.class set opened_at = now() where id = p_class and opened_at < now() - interval '1 day';
    end if;

    -- The number first, the marks after: a change landing between the two is sent again, never missed.
    select * into _log from fv.class_log where class_id = p_class;
    _log.number := coalesce(_log.number, 0);
    _log.whole_after := coalesce(_log.whole_after, 0);
    _whole := p_since is null or p_since > _log.number or p_since < _log.whole_after;
    return jsonb_build_object('number', _log.number, 'whole', _whole, 'outcomes', _outcomes,
                              'things', fv.things_since(p_class, case when not _whole then p_since end),
                              'marks', fv.marks_since(p_class, case when not _whole then p_since end),
                              'returns', fv.returns_since(p_class, case when not _whole then p_since end));
end;
$$;
revoke all on function public.exchange(uuid, uuid, bigint, jsonb) from public, anon;
grant execute on function public.exchange(uuid, uuid, bigint, jsonb) to authenticated;
