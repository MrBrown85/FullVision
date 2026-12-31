-- Undoes 002-returned-on-a-rubric.sql: fv.land_change as it was, and fv.mark_return_follow gone. Run only on Colin's yes.
-- Changes no row: a grade that has gone with its work to a rubric's rows stays there. Safe to run twice.
-- A save being taken in at that moment can fail once ("function does not exist"). The device keeps it and sends it again.
begin;
set local lock_timeout = '5s';
do $guard$ begin
    if not exists (select 1 from pg_proc p where p.oid = to_regprocedure('fv.land_change(uuid, uuid, jsonb, boolean)')
                      and md5(p.prosrc) in ('2560cdd0cc7612b03cf580c158b39c85', '6ce79e900b3c7f9215b3489198bd852c')) then
        raise exception 'fv.land_change is not the one expected, so nothing changed'; end if;
    if to_regprocedure('fv.mark_return_follow(fv.change)') is not null and not exists (
        select 1 from pg_proc p where p.oid = to_regprocedure('fv.mark_return_follow(fv.change)') and md5(p.prosrc) = 'b4279bfec62703a64d0d990744f28fc5') then
        raise exception 'another fv.mark_return_follow is there, so nothing changed'; end if;
end $guard$;

create or replace function fv.land_change(p_class uuid, p_device uuid, p_sent jsonb, p_may_edit boolean) returns jsonb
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

drop function if exists fv.mark_return_follow(fv.change);
commit;
