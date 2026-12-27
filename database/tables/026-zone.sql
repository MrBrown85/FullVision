-- The zone a class's days are counted in. British Columbia keeps UTC-7 all year (migrations/2026112411), which the
-- zone tables PostgreSQL comes with may not know yet. A name it doesn't know is read as BC too.
create function fv.zone(p_name text) returns text
language plpgsql stable set search_path = '' as $$
begin
    if coalesce(btrim(p_name), '') in ('', 'America/Vancouver') then return 'Etc/GMT+7'; end if;
    perform now() at time zone p_name;
    return p_name;
exception when invalid_parameter_value then
    return 'Etc/GMT+7';
end;
$$;
