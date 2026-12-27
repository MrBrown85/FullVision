-- What of a recording's part is kept: 1 to 100 ranges of whole milliseconds, in order, none over another, inside its length.
create function fv.are_ranges(p jsonb, p_ms integer) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
    _range jsonb;
    _end   integer := 0;
begin
    if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) not between 1 and 100 then return false; end if;
    for _range in select x from jsonb_array_elements(p) x loop
        if jsonb_array_length(_range) <> 2 or (_range->>0)::integer < _end or (_range->>1)::integer <= (_range->>0)::integer then
            return false;
        end if;
        _end := (_range->>1)::integer;
    end loop;
    return _end <= p_ms;
exception when data_exception then
    return false;
end;
$$;

create function fv.kept_ms(p_keep jsonb) returns bigint
language sql immutable set search_path = '' as $$
    select coalesce(sum((x->>1)::bigint - (x->>0)::bigint), 0)::bigint from jsonb_array_elements(p_keep) x
$$;

-- What was said in a recording: { lang, lines: [{ at, part, text }] }, made on a device by the students or their teacher.
create function fv.is_transcript(p jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
    if p is null then return null; end if;
    return coalesce(
        jsonb_typeof(p) = 'object' and octet_length(p::text) <= 110000 and p - array['lang', 'lines'] = '{}'
        and char_length(p->>'lang') between 1 and 20 and jsonb_typeof(p->'lines') = 'array' and jsonb_array_length(p->'lines') <= 5000
        and not exists (select 1 from jsonb_array_elements(p->'lines') l
                         where (l - array['at', 'part', 'text'] = '{}' and (l->>'at')::integer between 0 and 648000000
                                and char_length(l->>'part') between 1 and 40 and char_length(l->>'text') between 1 and 2000) is not true),
        false);
exception when data_exception then
    return false;
end;
$$;
