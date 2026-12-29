-- Whether this is a list of reporting terms: at most 6, each numbered once, named, and ending no earlier than it starts.
create function fv.are_terms(p jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
    return p is null or jsonb_typeof(p) = 'array' and jsonb_array_length(p) <= 6
       and (select count(distinct (t->>'number')::integer) = count(*)
                   and coalesce(bool_and((t->>'number')::integer between 1 and 6 and btrim(t->>'name') <> ''
                                         and (t->>'starts')::date <= (t->>'ends')::date), true)
              from jsonb_array_elements(p) t);
exception when data_exception then
    return false;
end;
$$;
