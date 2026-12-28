-- For the storage key alone: what one teacher's app would be told, so both databases can be compared class by class with no
-- one signed in. It asks a function the apps already use, or for the rows of a table ("rows":
-- { from, where, in }), as that teacher and with no more than their rights. The first thing it does is hold its transaction to reading: PostgreSQL then refuses every
-- write in it, whatever is asked, and will not let that be taken back.
create or replace function public.move_read(p_teacher uuid, p_call text, p_args jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
    _given   text[] := array(select jsonb_object_keys(p_args));
    _is_set  boolean;
    _typed   text;
    _list    text;
    _said    jsonb;
begin
    perform set_config('transaction_read_only', 'on', true);
    perform set_config('request.jwt.claims', jsonb_build_object('sub', p_teacher, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);

    if p_call = 'rows' then
        execute format('select coalesce(jsonb_agg(to_jsonb(r)), ''[]'') from public.%I r where r.%I::text in (select jsonb_array_elements_text($1))',
                       p_args->>'from', p_args->>'where') into _said using p_args->'in';
        return _said;
    end if;

    select p.proretset, a.typed, a.list into strict _is_set, _typed, _list
      from pg_catalog.pg_proc p
     cross join lateral (
        select string_agg(format('%I %s', p.proargnames[i], format_type(t, null)), ', ') as typed,
               string_agg(format('%1$I := s.%1$I', p.proargnames[i]), ', ') as list, count(*) as fits
          from unnest(p.proargtypes) with ordinality x (t, i) where p.proargnames[i] = any (_given)) a
     where p.pronamespace = 'public'::regnamespace and p.proname = p_call and p.prokind = 'f' and a.fits = cardinality(_given)
       and coalesce(p.proargnames[1:p.pronargs - p.pronargdefaults], '{}') <@ _given;

    execute format(case when _is_set then 'select coalesce(jsonb_agg(to_jsonb(r)), ''[]'') from %3$s public.%1$I(%2$s) r'
                        else 'select to_jsonb(r.said) from %3$s (select public.%1$I(%2$s) as said) r' end,
                   p_call, _list, case when _typed is not null then format('jsonb_to_record($1) s (%s) cross join lateral', _typed) end)
       into _said using p_args;
    return _said;
end;
$$;
revoke all on function public.move_read(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.move_read(uuid, text, jsonb) to service_role;
